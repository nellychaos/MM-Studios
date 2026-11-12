// White-rabbit fielders: Scout's rig + toon style (shared geometry & materials), FK pose library, locomotion cycles, dives,
// slides, pick-up-and-throw, catches, celebrations, spring ears. Purely visual: positions come from the sim (chasers) or
// from read-only visual targets (walk-in, backing up); outcomes come from a deterministic look-ahead of the sim (fieldplan.js).
import { HK } from './hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import * as THREE from 'three';
import { buildScoutMesh, useScoutMesh, sculptFurMats } from './scout_mesh.js'; // single-mesh rabbit (face C) for the whole cast; ?scoutmesh=0 = old
import { buildScout, outlineMaterial, toonGradient, furMats, charToon, toonOutline, TOK } from './scout.js';
import { planBall, planJob, planRun, planAdopt, supportTargets } from './fieldplan.js';
import { rigReady, rigMeta, rigTouch, makeRabbit, hasClip, clipLen, animate, runCycle, castItemOn, setRabbitLook, SCOUT_SCALE } from './rig.js'; import { fielderLook } from './looks.js'; // every cast member is the shared Scout rig (art/scout/)
import { buildBat as buildKitBat } from '../../../smash/kit3d.js';
import { keeperGloves } from './dress.js'; // the game's own meshes on the rig (the keeper's gloves)
export const FUR = 0xf7f4ef, INNER = 0xf2dcd6, TEAM = 0x2f5fd8, F_OUTLINE = 0xb0aa9f, F_SCALE = 1.3;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------- rig ----------------
let shared = null;
function sharedAssets() {
  if (shared) return shared; const g = toonGradient();
  shared = { mats: furMats('white'),
    outline: toonOutline(F_OUTLINE, 0.005), team: charToon(TEAM, { shade: 0x1f3f95, spec: 0.3 }), teamOl: toonOutline(0x182a5c, 0.005),
    glove: new THREE.SphereGeometry(0.062, 10, 8), geo: null };
  return shared;
}
const KEYS = ['hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'lowerArmL', 'handL', 'upperArmR', 'lowerArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
export function buildFielder(opts = {}) {
  const A = sharedAssets(), build = useScoutMesh() ? buildScoutMesh : buildScout, sc = opts.batter ? build({ kit: true, sticker: opts.sticker, cuff: opts.cuff }) : build({ kit: false, creamAccents: true });
  if (sc.bat && sc.bat.parent) sc.bat.parent.remove(sc.bat); // no bat
  // glTF nests SkinnedMeshes under the armature; procedural puts them on the group
  const skinned = []; sc.group.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  const mesh = skinned[0] || null;
  const outline = skinned.filter(o => o.material && o.material.side === THREE.BackSide);
  // Only share procedural geometry; glTF clones already share skeleton layout via SkeletonUtils
  if (mesh && sc.source !== 'gltf' && !opts.batter && !opts.fur) {
    if (!A.geo) A.geo = mesh.geometry; else { mesh.geometry.dispose(); mesh.geometry = A.geo; for (const o of outline) o.geometry = A.geo; }
    mesh.material = sc.sculpt ? sculptFurMats('white') : A.mats; for (const o of outline) o.material = A.outline;
  }
  if (mesh && opts.fur && !opts.batter) { mesh.material = sc.sculpt ? sculptFurMats(opts.furKind || 'oat', opts.fur, opts.furShade) : furMats(opts.furKind || 'oat', opts.fur, opts.furShade); for (const o of outline) o.material = toonOutline(opts.outline || TOK.oatLine, 0.007); }
  // coloured-kit vest (white-ball formats): torso shell on the spine bone, hidden by default; setKit() shows/colours it
  if (!opts.batter && opts.vest !== false) { const prof = [[0.155, -0.16], [0.168, -0.08], [0.16, 0.0], [0.145, 0.08], [0.12, 0.16], [0.09, 0.22]].map(([r, y]) => new THREE.Vector2(r * 1.07, y));
    const vg = new THREE.LatheGeometry(prof, 20); vg.scale(1, 1, 0.9); vg.translate(0, 0, 0.012); const vm = charToon(TEAM, { shade: 0x1f3f95, side: THREE.DoubleSide, unique: true });
    const vest = new THREE.Mesh(vg, vm); vest.name = 'kitVest'; vest.visible = false; vest.userData.kitVest = true; sc.bones.spine.add(vest);
    const vo = new THREE.Mesh(vg, toonOutline(0x182a5c, 0.005)); vest.add(vo); }
  // NO headbands on any rabbits. Keeper still gets team-coloured gloves.
  if (opts.keeper) for (const s of ['L', 'R']) { const gl = new THREE.Mesh(A.glove, A.team); gl.position.set(0, -0.03, 0.01); sc.bones['hand' + s].add(gl); const go = new THREE.Mesh(A.glove, A.teamOl); gl.add(go); }
  const f = { group: sc.group, bones: sc.bones, mesh, outline: outline[0] || null, keeper: !!opts.keeper, ears: sc.ears || { L: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })), R: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })) },
    pose: null, pos: V(0, 0, 0), heading: 0, phase: 0, prevPos: null, prevVel: V(0, 0, 0), speed: 0, first: true, source: sc.source || 'procedural' };
  // the shared rig inside the old group (which places and faces it); the old rabbit's meshes are hidden, its skeleton still runs the old poses
  // (code such as handWorld reads it), and its accessories go with it
  if (rigReady()) { const kind = opts.batter ? 'partner' : opts.keeper ? 'keeper' : opts.fur ? 'umpire' : 'fielder';
    sc.group.traverse(o => { if (o.isMesh || o.isLine) o.visible = false; });
    for (const c of sc.group.children) c.matrixWorldAutoUpdate = false; // QA perf: the hidden old rabbit is not walked every frame (a bone read still updates its own chain)
    f.rig = makeRabbit(null, kind, { parent: sc.group, far: opts.far ?? (rigTouch() && !opts.keeper) }); // phones: only the keeper keeps the outline and face
    if (opts.keeper) f.rig.gloves = keeperGloves(f.rig); // the Grok rule: the keeper wears team-coloured gloves
    if (opts.batter) f.rig.holder.scale.setScalar(0.93); // the Grok non-striker: a touch shorter than Scout (Nelson 2026-10-23)
    if (opts.batter && f.rig.socket) { f.rig.bat = buildKitBat(THREE, 'greynibbles', { lod: 'lo', outline: !rigTouch() }); f.rig.socket.add(f.rig.bat); } }
  return f;
}

// ---------------- pose library (rig-local Euler, YXZ; character faces +Z, its left = +X) ----------------
// conventions: lean fwd = +x (spine/chest); leg fwd = -x (thigh); knee bend = +x (shin); arm fwd/up = -x (upperArm); elbow = -x (lowerArm);
// arm out sideways: L +z, R -z; hips z roll: -k tips the body to its left (+X).
const Z3 = () => [0, 0, 0];
function P(o = {}) { const p = { lift: 0 }; for (const k of KEYS) p[k] = o[k] ? o[k].slice() : Z3(); p.lift = o.lift || 0; p.look = o.look === undefined ? 1 : o.look; return p; }
function mix(a, b, t) { const p = { lift: lerp(a.lift, b.lift, t), look: lerp(a.look, b.look, t) }; for (const k of KEYS) p[k] = [0, 1, 2].map(i => lerp(a[k][i], b[k][i], t));
  const d = t < 0.5 ? a : b; if (d._kind) { p._kind = d._kind; p._t = d._t; p._speed = d._speed; p._calm = d._calm; p._clip = d._clip; p._layer = d._layer; } return p; } // the action tag of the dominant pose (the shared rig plays its clip)
const flatFoot = (th, sh) => -(th + sh) * 0.9;
export const POSE = {
  stand: P({ spine: [0.04, 0, 0], upperArmL: [-0.15, 0, 0.12], upperArmR: [-0.15, 0, -0.12], lowerArmL: [-0.35, 0, 0], lowerArmR: [-0.35, 0, 0], thighL: [0, 0, 0.06], thighR: [0, 0, -0.06] }),
  ready: P({ spine: [0.42, 0, 0], chest: [0.12, 0, 0], neck: [-0.35, 0, 0], thighL: [-0.85, 0, 0.2], thighR: [-0.85, 0, -0.2], shinL: [1.25, 0, 0], shinR: [1.25, 0, 0], footL: [flatFoot(-0.85, 1.25), 0, 0], footR: [flatFoot(-0.85, 1.25), 0, 0],
    upperArmL: [-0.75, 0, -0.05], upperArmR: [-0.75, 0, 0.05], lowerArmL: [-0.55, 0, 0], lowerArmR: [-0.55, 0, 0] }),
  squat: P({ spine: [0.5, 0, 0], chest: [0.1, 0, 0], neck: [-0.5, 0, 0], thighL: [-1.55, 0, 0.42], thighR: [-1.55, 0, -0.42], shinL: [2.25, 0, 0], shinR: [2.25, 0, 0], footL: [-0.75, 0, 0], footR: [-0.75, 0, 0],
    upperArmL: [-1.05, 0, -0.25], upperArmR: [-1.05, 0, 0.25], lowerArmL: [-0.3, 0, 0], lowerArmR: [-0.3, 0, 0] }),
  catchChest: P({ spine: [0.15, 0, 0], thighL: [-0.3, 0, 0.12], thighR: [-0.3, 0, -0.12], shinL: [0.45, 0, 0], shinR: [0.45, 0, 0], upperArmL: [-1.25, 0, -0.35], upperArmR: [-1.25, 0, 0.35], lowerArmL: [-0.9, 0, 0], lowerArmR: [-0.9, 0, 0] }),
  catchHigh: P({ spine: [-0.15, 0, 0], neck: [0.3, 0, 0], upperArmL: [-2.75, 0, -0.2], upperArmR: [-2.75, 0, 0.2], lowerArmL: [-0.3, 0, 0], lowerArmR: [-0.3, 0, 0], thighL: [0, 0, 0.1], thighR: [0, 0, -0.1] }),
  hugBall: P({ spine: [0.35, 0, 0], chest: [0.2, 0, 0], upperArmL: [-0.9, 0, -0.45], upperArmR: [-0.9, 0, 0.45], lowerArmL: [-1.5, 0, 0], lowerArmR: [-1.5, 0, 0], thighL: [-0.4, 0, 0.1], thighR: [-0.4, 0, -0.1], shinL: [0.7, 0, 0], shinR: [0.7, 0, 0] }),
  kneel: P({ spine: [0.25, 0, 0], thighL: [-1.4, 0, 0.15], shinL: [1.45, 0, 0], footL: [0, 0, 0], thighR: [0.1, 0, -0.1], shinR: [1.6, 0, 0], footR: [0.4, 0, 0], upperArmL: [-0.4, 0, 0.2], upperArmR: [-0.4, 0, -0.2], lowerArmL: [-0.5, 0, 0], lowerArmR: [-0.5, 0, 0] }),
  dejected: P({ spine: [0.35, 0, 0], chest: [0.15, 0, 0], neck: [0.55, 0, 0], upperArmL: [-2.15, 0, 0.55], upperArmR: [-2.15, 0, -0.55], lowerArmL: [-1.9, 0, 0], lowerArmR: [-1.9, 0, 0], thighL: [-0.15, 0, 0.1], thighR: [-0.15, 0, -0.1], shinL: [0.35, 0, 0], shinR: [0.35, 0, 0], look: 0 }),
  // slide-miss groan: hands on head, hips drop, soft collapse (rabbit frustration, not human)
  groan: P({ hips: [0.05, 0, 0], spine: [0.55, 0, 0], chest: [0.2, 0, 0], neck: [0.7, 0, 0], upperArmL: [-2.55, 0, 0.85], upperArmR: [-2.55, 0, -0.85], lowerArmL: [-2.35, 0, 0], lowerArmR: [-2.35, 0, 0], handL: [0.4, 0, 0], handR: [0.4, 0, 0], thighL: [-0.55, 0, 0.18], thighR: [-0.55, 0, -0.18], shinL: [1.05, 0, 0], shinR: [1.05, 0, 0], footL: [-0.35, 0, 0], footR: [-0.35, 0, 0], look: 0 }),
  // keeper soft-hands present: gloves out in front of the pad, elbows soft
  glovePresent: P({ spine: [0.48, 0, 0], chest: [0.08, 0, 0], neck: [-0.4, 0, 0], thighL: [-1.45, 0, 0.35], thighR: [-1.45, 0, -0.35], shinL: [2.1, 0, 0], shinR: [2.1, 0, 0], footL: [-0.7, 0, 0], footR: [-0.7, 0, 0],
    upperArmL: [-1.15, 0, -0.55], upperArmR: [-1.15, 0, 0.55], lowerArmL: [-0.85, 0, 0], lowerArmR: [-0.85, 0, 0], handL: [0.15, 0.2, 0], handR: [0.15, -0.2, 0] }),
  gloveTake: P({ spine: [0.3, 0, 0], chest: [0.12, 0, 0], neck: [-0.15, 0, 0], thighL: [-1.1, 0, 0.25], thighR: [-1.1, 0, -0.25], shinL: [1.7, 0, 0], shinR: [1.7, 0, 0], footL: [-0.5, 0, 0], footR: [-0.5, 0, 0],
    upperArmL: [-1.35, 0, -0.4], upperArmR: [-1.35, 0, 0.4], lowerArmL: [-1.25, 0, 0], lowerArmR: [-1.25, 0, 0], handL: [0.35, 0.15, 0], handR: [0.35, -0.15, 0] }),
};
for (const k in POSE) POSE[k]._kind = k; // static poses are their own action

// dive at full stretch toward side s (+1 = its left/+X); body rolled ~80°, arms overhead, legs trailing
// sharper load → launch → stretch: contact aimed at ACTIONS.dive.lead (~0.40)
function divePose(s, reachLow) { return P({ hips: [0.12, 0, -s * 1.48], spine: [0.18, 0, -s * 0.1], chest: [0.08, 0, -s * 0.08], neck: [0.05, 0, s * 0.4],
  upperArmL: [-0.45 - reachLow, 0, 2.95], upperArmR: [-0.45 - reachLow, 0, -2.95], lowerArmL: [-0.15, 0, 0], lowerArmR: [-0.15, 0, 0],
  thighL: [0.2, 0, s > 0 ? 0.05 : 0.32], thighR: [-0.35, 0, s > 0 ? -0.32 : -0.05], shinL: [0.45, 0, 0], shinR: [0.95, 0, 0], footL: [0.55, 0, 0], footR: [0.55, 0, 0], look: 0.35 }); }
function loadPose(s) { const p = mix(POSE.ready, P(), 0); p.hips = [0.08, 0, s * 0.35]; p.spine = [0.55, 0, -s * 0.12]; p.chest = [0.15, 0, -s * 0.08];
  p.thighL = [-1.15, 0, s > 0 ? 0.55 : 0.08]; p.thighR = [-1.15, 0, s > 0 ? -0.08 : -0.55]; p.shinL = [1.65, 0, 0]; p.shinR = [1.65, 0, 0]; p.footL = [-0.5, 0, 0]; p.footR = [-0.5, 0, 0];
  p.upperArmL = [-0.9, 0, s > 0 ? 0.35 : 0.15]; p.upperArmR = [-0.9, 0, s > 0 ? -0.15 : -0.35]; p.lowerArmL = [-0.45, 0, 0]; p.lowerArmR = [-0.45, 0, 0]; return p; }
// feet-first slide: lead leg out straight, trail leg folded under, leaning back on the trailing hand; sweep with the right arm gathers the ball
function slidePose(sweep) { return P({ hips: [-0.82, 0, 0.22], spine: [-0.3 + 0.65 * sweep, -0.55 * sweep, 0.12], chest: [0.12 + 0.35 * sweep, -0.45 * sweep, 0], neck: [0.8 - 0.45 * sweep, 0.15 * sweep, 0],
  thighL: [-0.95, 0, 0.14], shinL: [0.05, 0, 0], footL: [0.4, 0, 0], thighR: [-0.45, 0.7, -1.15], shinR: [2.35, 0, 0], footR: [0.25, 0, 0],
  upperArmL: [0.95, 0, 0.6], lowerArmL: [0.25, 0, 0], upperArmR: [lerp(-0.15, -1.45, sweep), 0, lerp(-1.4, 0.55, sweep)], lowerArmR: [lerp(-0.1, -0.85, sweep), 0, 0], look: 0.75 }); }
// locomotion: speed (m/s) blends walk -> jog -> sprint; ph = gait phase
function locoPose(speed, ph) { const k = sm(0.2, 7.5, speed), A = lerp(0.35, 1.05, k), K = lerp(0.35, 1.9, k), s = Math.sin(ph), c = Math.cos(ph);
  const legs = (side) => { const sg = side === 'L' ? 1 : -1, ss = s * sg, cc = c * sg; const th = -0.12 * k - A * ss, sh = 0.15 + K * clamp(0.5 + 0.6 * Math.sin(ph * sg + (side === 'L' ? 1.4 : 1.4 + Math.PI)), 0, 1); return [th, sh, flatFoot(th, sh) * 0.4 - 0.25 * cc]; };
  const [tL, sL, fL] = legs('L'), [tR, sR, fR] = legs('R');
  return tagged('run', null, speed, P({ hips: [0, -0.18 * s * k, 0], spine: [0.08 + 0.28 * k, 0.12 * s * k, 0], chest: [0.05, -0.22 * s * k, 0], neck: [-0.2 * k, 0, 0],
    thighL: [tL, 0, 0.05], shinL: [sL, 0, 0], footL: [fL, 0, 0], thighR: [tR, 0, -0.05], shinR: [sR, 0, 0], footR: [fR, 0, 0],
    upperArmL: [A * 0.8 * s, 0, 0.1], upperArmR: [-A * 0.8 * s, 0, -0.1], lowerArmL: [-lerp(0.4, 1.45, k), 0, 0], lowerArmR: [-lerp(0.4, 1.45, k), 0, 0] })); }
// pick-up and throw with crow-hop: gather → hop (airborne) → plant (weight on front foot) → cock → release → follow
// t in seconds from the gather (0 = hand reaching the ball)
const THROW_T = { reach: 0.0, gather: 0.16, hop: 0.3, plant: 0.46, cock: 0.6, release: 0.74, done: 1.18 };
function throwPose(t) {
  const bend = P({ spine: [1.1, 0, 0], chest: [0.38, 0, 0], neck: [-0.65, 0, 0], thighL: [-1.2, 0, 0.18], shinL: [1.4, 0, 0], footL: [-0.22, 0, 0], thighR: [-0.12, 0, -0.18], shinR: [1.15, 0, 0], footR: [0.22, 0, 0],
    upperArmR: [-0.75, 0, 0.12], lowerArmR: [-0.05, 0, 0], upperArmL: [-0.65, 0, 0.18], lowerArmL: [-0.25, 0, 0], look: 0.5 });
  const gather = P({ spine: [0.32, 0, 0], thighL: [-0.55, 0, 0.14], shinL: [0.75, 0, 0], thighR: [-0.12, 0, -0.14], shinR: [0.65, 0, 0], upperArmL: [-1.05, 0, -0.22], upperArmR: [-1.05, 0, 0.32], lowerArmL: [-1.25, 0, 0], lowerArmR: [-1.35, 0, 0], look: 0.3 });
  // crow-hop airborne: both feet light, hips yaw toward target, ball still in throwing hand
  const hop = P({ lift: 0.14, hips: [0, -0.55, 0], spine: [0.05, 0, -0.08], chest: [0.05, -0.1, 0], neck: [0, 0.55, 0], thighL: [-0.35, 0, 0.2], shinL: [0.55, 0, 0], thighR: [-0.25, 0, -0.25], shinR: [0.7, 0, 0],
    upperArmL: [-1.1, 0, 0.55], lowerArmL: [-0.7, 0, 0], upperArmR: [0.35, 0, -0.9], lowerArmR: [-1.45, 0, 0], look: 0.15 });
  // plant: front (L) foot stamps, weight transfer, hips open side-on
  const plant = P({ hips: [0, -0.95, 0], spine: [-0.05, 0, -0.1], chest: [0, -0.15, 0], neck: [0, 0.85, 0], thighL: [-0.7, 0, 0.35], shinL: [0.2, 0, 0], footL: [0.05, 0, 0], thighR: [0.15, 0, -0.35], shinR: [0.75, 0, 0], footR: [0.35, 0, 0],
    upperArmL: [-1.25, 0, 0.75], lowerArmL: [-0.5, 0, 0], upperArmR: [1.15, 0, -1.15], lowerArmR: [-1.55, 0, 0], look: 0.05 });
  const cock = P({ hips: [0, -1.3, 0], spine: [-0.12, 0, -0.14], chest: [0, -0.22, 0], neck: [0, 1.15, 0], thighL: [-0.6, 0, 0.32], shinL: [0.22, 0, 0], thighR: [0.08, 0, -0.32], shinR: [0.65, 0, 0],
    upperArmL: [-1.4, 0, 0.95], lowerArmL: [-0.4, 0, 0], upperArmR: [1.7, 0, -1.25], lowerArmR: [-1.65, 0, 0], look: 0 });
  const release = P({ hips: [0, 0.2, 0], spine: [0.5, 0, 0.12], chest: [0.22, 0.28, 0], neck: [-0.22, 0, 0], thighL: [-0.8, 0, 0.22], shinL: [0.32, 0, 0], thighR: [0.4, 0, -0.22], shinR: [0.95, 0, 0], footR: [0.45, 0, 0],
    upperArmL: [-0.35, 0, 0.65], lowerArmL: [-0.95, 0, 0], upperArmR: [-2.5, 0, -0.28], lowerArmR: [-0.15, 0, 0], look: 0 });
  const follow = P({ hips: [0, 0.5, 0], spine: [0.8, 0, 0.12], chest: [0.22, 0.22, 0], neck: [-0.45, 0, 0], thighL: [-0.9, 0, 0.22], shinL: [0.48, 0, 0], thighR: [0.45, 0, -0.12], shinR: [1.15, 0, 0], footR: [0.65, 0, 0],
    upperArmL: [0.35, 0, 0.45], lowerArmL: [-0.65, 0, 0], upperArmR: [-0.55, 0, 0.75], lowerArmR: [-0.35, 0, 0], look: 0 });
  const T = THROW_T;
  if (t < T.gather) return mix(bend, gather, sm(0, T.gather, t));
  if (t < T.hop) return mix(gather, hop, sm(T.gather, T.hop, t));
  if (t < T.plant) return mix(hop, plant, sm(T.hop, T.plant, t));
  if (t < T.cock) return mix(plant, cock, sm(T.plant, T.cock, t));
  if (t < T.release) return mix(cock, release, sm(T.cock, T.release, t));
  if (t < T.done) return mix(release, follow, sm(T.release, T.done, t));
  return mix(follow, POSE.stand, sm(T.done, T.done + 0.45, t));
}
// catch celebration: hop with alternating arm pump + ear-friendly bounce (less stiff than locked overhead)
function celebratePose(t) {
  const ph = t * 6.2, b = Math.abs(Math.sin(ph)), b2 = Math.abs(Math.sin(ph * 0.5 + 0.4));
  const armsUp = mix(POSE.stand, POSE.catchHigh, 0.55 + 0.35 * b2);
  armsUp.upperArmL = [-2.55 - 0.35 * b, 0.15 * Math.sin(ph), -0.55 - 0.2 * b2];
  armsUp.upperArmR = [-2.55 - 0.25 * b2, -0.15 * Math.sin(ph), 0.55 + 0.2 * b];
  armsUp.lowerArmL = [-0.35 - 0.4 * b, 0, 0]; armsUp.lowerArmR = [-0.35 - 0.35 * b2, 0, 0];
  armsUp.thighL = [-0.45 * b, 0, 0.12]; armsUp.thighR = [-0.45 * b2, 0, -0.12];
  armsUp.shinL = [0.85 * b, 0, 0]; armsUp.shinR = [0.85 * b2, 0, 0];
  armsUp.spine = [0.05 - 0.12 * b, 0.18 * Math.sin(ph * 0.7), 0];
  armsUp.hips = [0, 0.12 * Math.sin(ph * 0.7), 0];
  armsUp.lift = 0.28 * b * (t < 2.4 ? 1 : Math.max(0, 1 - (t - 2.4) / 0.45)); armsUp.look = 0.15; return armsUp;
}

// ---------------- action timelines: return { pose, dx (lateral, toward side), dy (forward), lift, ballInHand, ballFree, impact } ----------------
export const ACTIONS = {
  dive: { lead: 0.40, len: 2.5 }, slide: { lead: 0.48, len: 3.0 }, pickup: { lead: 0.22, len: 1.9 }, catch: { lead: 0.3, len: 3.2 }, keeper: { lead: 0.15, len: 2.1 }, slideMiss: { lead: 0.52, len: 2.6 },
  runCatch: { lead: 0.3, len: 2.8 }, highCatch: { lead: 0.36, len: 2.9 }, boundaryCatch: { lead: 0.3, len: 3.3 }, drop: { lead: 0.3, len: 2.2 }, diveDrop: { lead: 0.40, len: 2.3 },
  fumble: { lead: 0.2, len: 0.75 }, through: { lead: 0.2, len: 0.85 }, bobble: { lead: 0.2, len: 0.5 }, backerCollect: { lead: 0, len: 9 },
};
// every pose carries its action (kind, time from the action's start, run speed), so the shared rig can play the clip for it
function tagged(kind, t, speed, p) { p._kind = kind; p._t = t; p._speed = speed; return p; }
export function actionPose(kind, t, o = {}) { // returns { pose, lift, ... } (or a bare pose); the pose gets the action tag
  const r = actionPose0(kind, t, o); if (!r) return r; const p = r.pose || r; if (p._kind === 'run') return r;
  const q = tagged(kind, t, null, Object.assign({}, p)); q._side = o.side || 1; return r.pose ? Object.assign({}, r, { pose: q }) : q; }
function actionPose0(kind, t, o = {}) {
  const s = o.side || 1;
  if (kind === 'dive' || kind === 'diveCatch' || kind === 'diveDrop') {
    // load 0-0.12, launch 0.12-0.40 (airborne, contact ~lead), land/slide 0.40-0.95, get-up kneel 0.95-1.35, stand/throw 1.35-1.9
    const load = loadPose(s), d = divePose(s, o.low ? 0.7 : 0.25);
    const hug = mix(d, P({ hips: d.hips.slice(), spine: [0.25, 0, -s * 0.12], chest: [0.15, 0, -s * 0.08], neck: [0.1, 0, s * 0.25],
      upperArmL: [-1.35, 0, 1.55], upperArmR: [-1.35, 0, -1.55], lowerArmL: [-1.4, 0, 0], lowerArmR: [-1.4, 0, 0],
      thighL: d.thighL.slice(), thighR: d.thighR.slice(), shinL: d.shinL.slice(), shinR: d.shinR.slice(), footL: d.footL.slice(), footR: d.footR.slice(), look: 0.2 }), 1);
    const lying = mix(d, P({ hips: [0.3, 0, -s * 1.55], spine: [0.35, 0, -s * 0.05], chest: [0.1, 0, 0], neck: [0.2, 0, s * 0.2],
      upperArmL: [-0.5, 0, 2.4], upperArmR: [-0.5, 0, -2.4], lowerArmL: [-0.3, 0, 0], lowerArmR: [-0.3, 0, 0],
      thighL: [0.25, 0, 0.15], thighR: [-0.2, 0, -0.15], shinL: [0.6, 0, 0], shinR: [0.85, 0, 0], look: 0.25 }), 1);
    let pose, lift = 0, dx = 0, impact = 0;
    if (t < 0.12) pose = mix(o.from || POSE.ready, load, sm(0, 0.12, t));
    else if (t < 0.40) { pose = mix(load, d, sm(0.12, 0.34, t)); lift = 0.42 * Math.sin(Math.PI * clamp((t - 0.14) / 0.28, 0, 1)); }
    else if (t < 0.95) { pose = mix(d, kind === 'diveCatch' ? hug : lying, sm(0.42, 0.88, t)); if (t < 0.55) impact = sm(0.40, 0.48, t) * 28; }
    else if (t < 1.35) pose = mix(kind === 'diveCatch' ? hug : lying, POSE.kneel, sm(0.95, 1.35, t));
    else if (t < 1.85) pose = mix(POSE.kneel, kind === 'diveCatch' ? celebratePose(t - 1.35) : POSE.stand, sm(1.35, 1.85, t));
    else pose = kind === 'diveCatch' ? celebratePose(t - 1.35) : mix(POSE.stand, POSE.stand, 1);
    dx = (o.reach || 0.65) * sm(0.1, 0.42, t) + 0.4 * sm(0.40, 0.78, t);
    return { pose, dx, lift, ballInHand: t > 0.40, ground: t > 0.38 && t < 1.4, impact, phase: t < 0.12 ? 'load' : t < 0.40 ? 'launch' : t < 0.95 ? 'land' : t < 1.35 ? 'getUp' : 'recover' };
  }
  if (kind === 'slide' || kind === 'slideMiss') {
    // run-in 0-0.18, drop 0.18-0.28, slide+sweep 0.28-0.85 (gather ~0.55), get-up 0.95-1.55, then throw / groan
    const run = locoPose(7.2, t * 14.5); let pose, dy = 0, impact = 0;
    if (t < 0.18) pose = mix(run, slidePose(0), sm(0.08, 0.18, t));
    else if (t < 0.95) {
      const sw = kind === 'slide' ? sm(0.32, 0.62, t) : 0.18 * sm(0.32, 0.55, t);
      pose = slidePose(sw); if (t > 0.2 && t < 0.4) impact = sm(0.2, 0.28, t) * 22;
    } else if (t < 1.45) pose = mix(slidePose(kind === 'slide' ? 1 : 0.18), POSE.kneel, sm(0.95, 1.45, t));
    else if (kind === 'slideMiss') pose = mix(POSE.kneel, mix(POSE.dejected, POSE.groan, sm(1.55, 1.9, t)), sm(1.45, 1.85, t));
    else pose = mix(POSE.kneel, POSE.stand, sm(1.45, 1.85, t));
    const v0 = 7.4; dy = t < 0.18 ? v0 * t : v0 * 0.18 + v0 * 0.58 / 2 * (1 - Math.pow(1 - clamp((t - 0.18) / 0.58, 0, 1), 2));
    return { pose, dy, lift: 0, ballInHand: kind === 'slide' && t > 0.55, ground: t > 0.16 && t < 1.45, impact, phase: t < 0.18 ? 'run' : t < 0.95 ? 'slide' : t < 1.45 ? 'getUp' : (kind === 'slideMiss' ? 'groan' : 'recover'), sweep: kind === 'slide' && t > 0.32 && t < 0.7 };
  }
  if (kind === 'pickup') {
    const tp = t < 0.1 ? mix(o.from || locoPose(5, t * 12), throwPose(0), sm(0, 0.1, t)) : throwPose(t - 0.1);
    const phase = t < 0.1 + THROW_T.gather ? 'gather' : t < 0.1 + THROW_T.hop ? 'hop' : t < 0.1 + THROW_T.plant ? 'plant' : t < 0.1 + THROW_T.release ? 'throw' : 'follow';
    return { pose: tp, ballInHand: t > 0.2, throwT: 0.1 + THROW_T.release, lift: tp.lift || 0, phase };
  }
  if (kind === 'catch') {
    const high = (o.z || 1) > 1.5, c = high ? POSE.catchHigh : POSE.catchChest; let pose, impact = 0;
    if (t < 0.28) pose = mix(o.from || POSE.ready, c, sm(0, 0.28, t));
    else if (t < 0.55) { pose = mix(c, POSE.hugBall, sm(0.28, 0.55, t)); impact = sm(0.28, 0.38, t) * 18; }
    else pose = mix(POSE.hugBall, celebratePose(t - 0.55), sm(0.55, 0.95, t));
    return { pose, lift: t > 0.55 ? pose.lift : 0, ballInHand: t > 0.28, impact, phase: t < 0.28 ? 'present' : t < 0.55 ? 'take' : 'celebrate' };
  }
  if (kind === 'keeper') {
    let pose, impact = 0;
    if (t < 0.12) pose = mix(o.from || POSE.squat, POSE.glovePresent, sm(0, 0.12, t));
    else if (t < 0.32) { pose = mix(POSE.glovePresent, POSE.gloveTake, sm(0.12, 0.28, t)); impact = sm(0.14, 0.24, t) * 14; }
    else if (t < 0.7) pose = mix(POSE.gloveTake, POSE.hugBall, sm(0.32, 0.55, t));
    else pose = mix(POSE.hugBall, POSE.stand, sm(0.7, 1.25, t));
    return { pose, ballInHand: t > 0.18, impact, phase: t < 0.12 ? 'present' : t < 0.32 ? 'take' : 'settle' };
  }
  if (kind === 'runCatch') {
    // running catch: arrive at sprint, hands present on the run, take ~0.30 with momentum carrying through, decelerate, celebrate
    const run = locoPose(lerp(7, 1.5, sm(0.3, 0.9, t)), t * 13), present = mix(POSE.catchChest, P({ ...POSE.catchChest, spine: [0.3, 0, 0] }), 0.5);
    let pose, impact = 0; const legs = (up) => { const p = mix(run, up, 1); for (const k of ['hips', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR']) p[k] = run[k].slice(); return p; };
    if (t < 0.3) pose = legs(mix(o.from || run, present, sm(0, 0.26, t)));
    else if (t < 0.9) { pose = legs(mix(present, POSE.hugBall, sm(0.3, 0.55, t))); impact = sm(0.3, 0.38, t) * 16; if (t > 0.6) pose = mix(pose, POSE.hugBall, sm(0.6, 0.9, t)); }
    else pose = mix(POSE.hugBall, celebratePose(t - 0.9), sm(0.9, 1.3, t));
    const dy = 7 * Math.min(t, 0.3) + (t > 0.3 ? 7 * 0.6 / 2 * (1 - Math.pow(1 - clamp((t - 0.3) / 0.6, 0, 1), 2)) : 0);
    return { pose, dy, lift: t > 0.9 ? pose.lift : 0, ballInHand: t > 0.3, impact, phase: t < 0.3 ? 'present' : t < 0.9 ? 'take+carry' : 'celebrate' };
  }
  if (kind === 'highCatch') {
    // high catch overhead: dip 0–0.14, spring 0.14–0.36 (arms extend, fingers up), take at the top ~0.36, land 0.6, pull in, celebrate
    const load = P({ ...mix(POSE.ready, POSE.catchHigh, 0.25), thighL: [-0.9, 0, 0.15], thighR: [-0.9, 0, -0.15], shinL: [1.4, 0, 0], shinR: [1.4, 0, 0] });
    const reach = P({ ...POSE.catchHigh, spine: [-0.22, 0, 0], neck: [0.45, 0, 0], footL: [0.5, 0, 0], footR: [0.5, 0, 0] });
    let pose, lift = 0, impact = 0;
    if (t < 0.14) pose = mix(o.from || POSE.ready, load, sm(0, 0.14, t));
    else if (t < 0.36) { pose = mix(load, reach, sm(0.14, 0.32, t)); lift = 0.38 * Math.sin(Math.PI * 0.5 * clamp((t - 0.14) / 0.22, 0, 1)); }
    else if (t < 0.62) { pose = mix(reach, POSE.catchChest, sm(0.36, 0.6, t)); lift = 0.38 * Math.cos(Math.PI * 0.5 * clamp((t - 0.36) / 0.24, 0, 1)); impact = sm(0.36, 0.44, t) * 18; }
    else if (t < 0.95) { pose = mix(POSE.catchChest, POSE.hugBall, sm(0.62, 0.9, t)); if (t < 0.72) pose = mix(pose, load, 0.4 * (1 - sm(0.62, 0.72, t))); }
    else pose = mix(POSE.hugBall, celebratePose(t - 0.95), sm(0.95, 1.35, t));
    return { pose, lift: t >= 0.95 ? pose.lift : lift, ballInHand: t > 0.36, impact, phase: t < 0.14 ? 'dip' : t < 0.36 ? 'spring' : t < 0.62 ? 'take+land' : t < 0.95 ? 'secure' : 'celebrate' };
  }
  if (kind === 'boundaryCatch') {
    // near the rope: take at ~0.30, momentum drives him back toward the rope, teeter on the toes with arms out, steady, celebrate
    const take = mix(POSE.catchChest, POSE.catchHigh, 0.45); let pose, impact = 0, dy = 0;
    if (t < 0.3) pose = mix(o.from || POSE.ready, take, sm(0, 0.26, t));
    else if (t < 1.4) { const w = Math.sin((t - 0.3) * 11) * (1 - sm(0.5, 1.4, t)), base = mix(take, POSE.hugBall, sm(0.3, 0.5, t));
      pose = mix(base, P({ ...base, spine: [-0.2 + 0.25 * w, 0, 0.35 * w], neck: [0.2, 0, -0.3 * w], upperArmL: [-0.4, 0, 1.25 + 0.4 * w], lowerArmL: [-0.2, 0, 0], thighL: [-0.25, 0, 0.1], thighR: [0.15, 0, -0.1], footL: [0.45, 0, 0], footR: [0.45, 0, 0] }), sm(0.4, 0.62, t) * (1 - sm(1.1, 1.4, t)));
      impact = t < 0.4 ? sm(0.3, 0.38, t) * 16 : 0; dy = -0.8 * sm(0.3, 0.7, t); }
    else { pose = mix(POSE.hugBall, celebratePose(t - 1.4), sm(1.4, 1.8, t)); dy = -0.8; }
    return { pose, dy, lift: t > 1.4 ? pose.lift : 0, ballInHand: t > 0.3, impact, phase: t < 0.3 ? 'present' : t < 1.4 ? 'teeter' : 'celebrate' };
  }
  if (kind === 'drop') {
    // drop: hands present 0–0.30, ball bursts out at 0.30 (hands snap open, spine recoils), juggle-grab misses 0.35–0.7, hands to head 0.8–1.6
    const c = (o.z || 1) > 1.6 ? POSE.catchHigh : POSE.catchChest; let pose, impact = 0;
    const burst = P({ ...c, spine: [-0.05, 0, 0], neck: [0.25, 0, 0], upperArmL: [-1.9, 0, -0.75], upperArmR: [-1.9, 0, 0.75], lowerArmL: [-0.2, 0, 0], lowerArmR: [-0.2, 0, 0], thighL: [-0.25, 0, 0.12], thighR: [-0.25, 0, -0.12], shinL: [0.4, 0, 0], shinR: [0.4, 0, 0] });
    const grab = P({ ...POSE.hugBall, spine: [0.65, 0, 0], neck: [-0.2, 0, 0], upperArmL: [-1.05, 0, -0.15], upperArmR: [-1.05, 0, 0.15] });
    if (t < 0.3) pose = mix(o.from || POSE.ready, c, sm(0, 0.26, t));
    else if (t < 0.45) { pose = mix(c, burst, sm(0.3, 0.4, t)); impact = sm(0.3, 0.36, t) * 20; }
    else if (t < 0.75) pose = mix(burst, grab, sm(0.45, 0.65, t));
    else if (t < 1.7) pose = mix(grab, POSE.groan, sm(0.8, 1.15, t));
    else pose = mix(POSE.groan, POSE.dejected, sm(1.7, 2.1, t));
    return { pose, lift: 0, ballInHand: false, impact, phase: t < 0.3 ? 'present' : t < 0.45 ? 'burst' : t < 0.75 ? 'grab' : 'groan' };
  }
  // v19 misfields. barrier/hands down 0–lead, then: fumble = ball pops off the palms, juggle, scramble down; through = ball beats the
  // hands/legs, spine snaps round looking back (turn-and-chase follows from locomotion); bobble = small spill, quick re-grab
  if (kind === 'fumble' || kind === 'through' || kind === 'bobble') {
    const low = P({ ...POSE.squat, spine: [0.85, 0, 0], neck: [-0.6, 0, 0], upperArmL: [-0.5, 0, -0.2], upperArmR: [-0.5, 0, 0.2], lowerArmL: [-0.3, 0, 0], lowerArmR: [-0.3, 0, 0] });
    let pose, impact = 0, dy = 0;
    if (t < 0.2) pose = mix(o.from || POSE.ready, low, sm(0, 0.18, t));
    else if (kind === 'through') { const back = P({ ...POSE.ready, spine: [0.3, 0.9 * s, 0], chest: [0.1, 0.5 * s, 0], neck: [0.1, 0.8 * s, 0], upperArmL: [-0.9, 0, 0.4], upperArmR: [-0.6, 0, -0.6] });
      pose = t < 0.4 ? mix(low, P({ ...low, neck: [0.3, 0, 0], spine: [1.0, 0, 0] }), sm(0.2, 0.3, t)) : mix(low, back, sm(0.4, 0.7, t)); impact = t < 0.3 ? sm(0.2, 0.25, t) * 6 : 0; }
    else { const pop = P({ ...low, spine: [0.45, 0, 0], neck: [-0.1, 0, 0], upperArmL: [-1.4, 0, -0.5], upperArmR: [-1.4, 0, 0.5], lowerArmL: [-0.6, 0, 0], lowerArmR: [-0.6, 0, 0] }), grab = P({ ...low, spine: [1.0, 0, 0], upperArmL: [-0.2, 0, -0.1], upperArmR: [-0.2, 0, 0.1] });
      const e = kind === 'bobble' ? 0.5 : 0.75; pose = t < 0.38 ? mix(low, pop, sm(0.2, 0.3, t)) : mix(pop, grab, sm(0.38, e, t)); impact = t < 0.3 ? sm(0.2, 0.26, t) * 10 : 0; dy = kind === 'fumble' ? 0.3 * sm(0.4, 0.75, t) : 0; }
    return { pose, dy, lift: 0, ballInHand: false, impact, phase: t < 0.2 ? 'barrier' : kind };
  }
  // backer-up: arrive, crouch side-on behind the stumps with hands together low, collect if the throw reaches
  if (kind === 'backerCollect') { const crouch = P({ ...POSE.squat, spine: [0.7, 0, 0], neck: [-0.55, 0, 0], upperArmL: [-0.7, 0, -0.3], upperArmR: [-0.7, 0, 0.3], lowerArmL: [-0.5, 0, 0], lowerArmR: [-0.5, 0, 0] });
    const pose = o.collect != null && t > o.collect ? mix(crouch, POSE.hugBall, sm(o.collect, o.collect + 0.25, t)) : mix(o.from || POSE.ready, crouch, sm(0, 0.3, t)); return { pose, lift: 0, ballInHand: o.collect != null && t > o.collect + 0.1, phase: 'backer' }; }
  if (kind === 'celebrate') { const p = celebratePose(t); return { pose: p, lift: p.lift, phase: 'celebrate' }; }
  return { pose: POSE.stand };
}

// ---------------- apply pose to rig ----------------
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), UPW = V(0, 0, 1), _v = V(0, 0, 0);
const GROUND_PTS = [['toeL', 0.05], ['toeR', 0.05], ['footL', 0.06], ['footR', 0.06], ['shinL', 0.08], ['shinR', 0.08], ['handEndL', 0.06], ['handEndR', 0.06], ['lowerArmL', 0.07], ['lowerArmR', 0.07], ['hips', 0.24], ['spine', 0.27], ['chest', 0.22], ['headTop', 0.12], ['head', 0.17]];
export function applyFielderPose(f, pose, worldPos, heading, dt, opts = {}) {
  const B = f.bones, g = f.group;
  for (const k in B) B[k].quaternion.identity(); B.root.scale.setScalar(F_SCALE); B.hips.position.set(0, 0.48, 0);
  for (const k of KEYS) B[k].rotation.set(pose[k][0], pose[k][1], pose[k][2], 'YXZ');
  const hx = Math.cos(heading), hy = Math.sin(heading); _m.makeBasis(V(-hy, hx, 0), UPW, V(hx, hy, 0)); g.quaternion.setFromRotationMatrix(_m);
  g.position.set(worldPos.x, worldPos.y, 0); g.updateMatrixWorld(true);
  // ground contact: lowest body point sits on the grass (+ airborne lift)
  let minZ = 1e9; for (const [n, r] of GROUND_PTS) { B[n].getWorldPosition(_v); minZ = Math.min(minZ, _v.z - r * F_SCALE); }
  g.position.z = -minZ + (pose.lift || 0) + (opts.lift || 0); g.updateMatrixWorld(true);
  // head: track the ball (roll-free), weighted by pose.look
  const look = (pose.look === undefined ? 1 : pose.look) * (opts.lookW === undefined ? 1 : opts.lookW);
  if (opts.lookAt && look > 0.01) { B.head.updateWorldMatrix(true, false); const hp = V().setFromMatrixPosition(B.head.matrixWorld), des = opts.lookAt.clone().sub(hp).normalize();
    B.head.getWorldQuaternion(_q); const fwd = V(0, 0, 1).applyQuaternion(_q); if (fwd.dot(des) > -0.2) { const xA = UPW.clone().cross(des).normalize(), yA = des.clone().cross(xA); const qL = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, yA, des));
      const tgt = _q.clone().slerp(qL, 0.75 * look); B.head.parent.getWorldQuaternion(_q); B.head.quaternion.copy(_q.invert().multiply(tgt)); B.head.updateMatrixWorld(true); } }
  // spring ears driven by head acceleration (head-local), stiff bases / floppy tips, same model as Scout
  B.head.updateWorldMatrix(true, false); const hp = V().setFromMatrixPosition(B.head.matrixWorld); const ddt = Math.max(1e-3, dt);
  const vel = f.first || !f.prevHead ? V() : hp.clone().sub(f.prevHead).divideScalar(ddt); const acc = f.first ? V() : vel.clone().sub(f.prevVel).divideScalar(ddt);
  f.prevHead = hp; f.prevVel = vel; f.first = false; B.head.getWorldQuaternion(_q); const aL = acc.clone().applyQuaternion(_q.clone().invert()).clampLength(0, 60);
  // impact impulse (dive land / slide / catch / glove take): shove ears forward+out briefly so springs react
  if (opts.impact) { aL.z += opts.impact * 0.55; aL.x += (opts.impactSide || 0) * opts.impact * 0.35; aL.clampLength(0, 90); }
  const upL = V(0, 0, 1).applyQuaternion(_q.clone().invert()); const qUp = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), upL), 0.45);
  const restL = [-0.05, -0.1, -0.24], restR = [0.07, 0.15, 0.32], tt = (opts.time || 0);
  for (const s of ['L', 'R']) { const sp = f.ears[s], rest = s === 'L' ? restL : restR;
    for (let i = 0; i < 3; i++) { const e = sp[i], gain = 0.004 * (i + 1), lim = 0.3 + 0.12 * i;
      const tx = clamp(aL.z * gain, -lim, lim) + (opts.droop || 0) * (0.3 + 0.2 * i), tz = clamp(-aL.x * gain * 0.6, -lim * 0.6, lim * 0.6) + Math.sin(tt * 2.3 + i * 0.7 + (s === 'L' ? 0 : 1.3)) * 0.02 * (i + 1);
      if (dt > 0) { const k = opts.impact ? 95 : 72, c = opts.impact ? 14 : 9.5, n = Math.ceil(dt / 0.008), h = dt / n; for (let j = 0; j < n; j++) { e.vx += (k * (tx - e.ox) - c * e.vx) * h; e.vz += (k * (tz - e.oz) - c * e.vz) * h; e.ox += e.vx * h; e.oz += e.vz * h; } } else { e.ox = tx; e.oz = tz; }
      const bone = B[`ear${s}${i}`]; bone.rotation.set(e.ox, 0, rest[i] + e.oz, 'XYZ'); if (i === 0) bone.quaternion.premultiply(qUp); } }
  if (!f.rig) B.root.updateMatrixWorld(true); // the rig draws the character; the old skeleton updates only where it is read
  if (f.rig) { g.position.z = (pose.lift || 0) + (opts.lift || 0); g.updateMatrixWorld(true); rigFollow(f, pose, opts, dt); } // the rig stands on the grass
}
// the action -> the cast clip on the shared rig (the Scout session's batch 3, events in scout_anims.json). [clip, offset]: the clip
// time is the action's time plus offset (the old THROW_T counts from the gather, the clip 0.1 s earlier). A function picks by side,
// rabbit or state. hand: [event, 'R' | 'L' | 'both'] puts that paw on the ball at that event. The keeper's action (a take) plays
// keeper_take with its take event (0.2 s) on the ball's arrival (the action's lead); without an action time he holds his crouch.
const CAST_CLIP = {
  clip: (R, p) => [p._clip], // a rig clip by name at _t (the batters' director, runners.js)
  stand: R => (R.kind === 'umpire' ? 'ump_stand' : 'idle'), ready: 'field_ready', deep: 'field_ready', backerCollect: 'field_ready', squat: 'keeper_up',
  keeper: (R, p) => (p._t != null ? ['keeper_take', 0.05, ['take', 'both']] /* 0.05 = the take event 0.2 less ACTIONS.keeper.lead 0.15 */ : p._up ? 'keeper_up' : 'keeper_crouch'), glovePresent: 'keeper_crouch', gloveTake: ['keeper_take', 0, ['take', 'both']],
  catch: ['catch', 0, ['take', 'both']], catchChest: ['catch', 0, ['take', 'both']], runCatch: ['run_catch', 0, ['take', 'both']],
  highCatch: ['high_catch', 0, ['take', 'both']], catchHigh: ['high_catch', 0, ['take', 'both']], boundaryCatch: ['boundary_catch', 0, ['take', 'both']],
  dive: (R, p) => (p._side < 0 ? 'dive_R' : 'dive_L'), diveDrop: (R, p) => [p._side < 0 ? 'dive_drop_R' : 'dive_drop_L', 0, ['contact', 'both']],
  diveCatch: (R, p) => [p._side < 0 ? 'dive_catch_R' : 'dive_catch_L', 0, ['contact', 'both']],
  slide: 'slide', slideMiss: 'slide_miss', runTurn: 'run_turn', runDive: 'run_dive', runSlide: 'run_slide_bat', callNo: 'call_no', // the batters' turn, dive, bat slide and "no" call (cast.js; the clip time comes as _t)
  pickup: ['pickup_throw', 0], fumble: ['fumble', 0, ['contact', 'both']], bobble: 'fumble', through: 'fumble', drop: ['drop', 0, ['take', 'both']],
  celebrate: 'celebrate', dejected: 'dejected', groan: 'groan', kneel: 'idle', hugBall: 'idle',
  // v33 the fielding clips (clips-feel e9f44e1, FIELDING.md 2.9): the clip time comes already warped to the sim's gather and release (GATHER_CLIP)
  g_attack: (R, p) => [p._side < 0 ? 'attack_pickup_throw_R' : 'attack_pickup_throw_L', 0, ['gather', 'R']], g_flick: ['underarm_flick', 0, ['gather', 'R']],
  g_barrier: ['long_barrier', 0, ['gather', 'both']], g_turn: ['turn_pickup_throw', 0, ['gather', 'both']], g_slide: ['slide_stop_throw', 0, ['sweep', 'R']],
  g_dive: (R, p) => [p._side < 0 ? 'dive_stop_throw_R' : 'dive_stop_throw_L', 0, ['contact', 'both']], g_diveStop: (R, p) => [p._side < 0 ? 'dive_stop_R' : 'dive_stop_L', 0, ['contact', 'both']],
  keeperTakeBreak: (R, p) => [p._side < 0 ? 'keeper_take_break_R' : 'keeper_take_break_L', 0, ['take', 'both']], bowlerTakeBreak: (R, p) => [p._side < 0 ? 'bowler_take_break_R' : 'bowler_take_break_L', 0, ['take', 'both']],
  watch: 'field_watch', fieldStart: (R, p) => (p._side < 0 ? 'field_start_R' : 'field_start_L'),
  signal_four: 'signal_four', signal_six: 'signal_six', signal_wide: 'signal_wide', signal_out: 'signal_out', signal_bowled: 'signal_out', signal_lbw: 'signal_out',
  signal_caught: 'signal_out', signal_run: 'signal_out', signal_stumped: 'signal_out'
};
const _rel = V();
function rigFollow(f, pose, opts, dt) {
  const R = f.rig, kind = pose._kind || 'stand', t = pose._t, meta = rigMeta().clips;
  let clip, time = null, hands = null;
  let sway = null; // the walks: a third of the clip's pelvis swing (rig.js dampHips)
  R.calmT = pose._calm ? 0.3 : Math.max(0, (R.calmT || 0) - dt); const calm = R.calmT > 0; // held 0.3 s: a calm tag that comes and goes would swap the ladder (stride > walk_brisk > stride)
  if (kind === 'run') { const rc = runCycle(R, dt, pose._speed || 0, R.kind === 'partner', calm); if (rc) { clip = rc.clip; time = rc.time; if (calm && /^walk(_brisk)?$/.test(clip)) sway = WALK_SWAY; } else clip = 'idle'; }
  else if (kind === 'bowl') { // the delivery: the clip's release event on the sim's release (t = 0); the bowling paw on the release point
    clip = hasClip(R, 'bowl_' + pose._variant) ? 'bowl_' + pose._variant : 'bowl_pace'; const ev = (meta[clip] || {}).events || {}, rel = ev.release ? ev.release.time : 1.33;
    time = Math.max(0, rel + (t || 0)); if (opts.release) hands = [{ event: 'release', hand: 'R', target: opts.release, pre: 0.14, post: 0.14 }];
  } else if (R.kind === 'partner' && kind === 'stand' && opts.backingUp != null && hasClip(R, 'backing_up')) { // backing up with the bowler's release
    clip = 'backing_up'; time = Math.max(0, ((meta.backing_up.events || {}).release || { time: 0.83 }).time + opts.backingUp);
  } else {
    let m = CAST_CLIP[kind] || 'idle'; if (typeof m === 'function') m = m(R, pose); if (typeof m === 'string') m = [m];
    clip = m[0]; if (!hasClip(R, clip)) clip = 'idle';
    if (t != null && meta[clip] && !meta[clip].loop) time = Math.max(0, t + (m[1] || 0));
    if (kind === 'clip' && t != null) time = t; // the batters' director times loops too (backing_up_walk at his pace)
    if (m[2] && opts.lookAt && time != null) hands = [{ event: m[2][0], hand: m[2][1], target: opts.lookAt }]; // the ball (the head already watches it)
  }
  animate(R, dt, { clip, time, look: opts.lookAt || null, hands, fade: pose._fade, sway, layer: pose._layer || null }); // _fade 1: a cut (a clip whose first frame matches the last one's end)
}
export function handWorld(f, side = 'R') { const v = V(), b = f.rig && f.rig.bones['handEnd' + side]; (b || f.bones['handEnd' + side]).getWorldPosition(v); return v; } // the rig's own paw when there is one

// ---------------- in-game director ----------------
// v31 running stand-in (RUNNING.md 2.7): the sim keeps the ball live after the gather; until fielding-feel draws the live throw, the drawn
// fielders treat the gather as the end of their play, as before (plan.finishTick is the gather)
const fdone = S => S.phase === 'done' || !!(S.field && S.field.gatherTick != null);
// t3: sim (x, y, z) -> three. Everything here reads S; nothing writes to it.
// v25: free flight of an unhit ball past the stumps until it reaches the keeper's line (sim coords; same g / bounce model as the sim)
function keeperFlight(S, C, F) { const b = { ...S.ball }, d = S.d || {}, dt = 1 / 120, pts = []; let t = 0;
  while (t < 2.5 && b.y < F.y0 - 0.2) { b.vz -= C.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.z <= 0 && b.vz < 0) { b.z = 0; b.vz = -b.vz * (b.bounced ? 0.4 : (d.bounceE || 0.55)); b.vy *= 0.9; b.bounced = true; } t += dt; pts.push([b.x, b.y, b.z]); }
  // a ball wider than his gloves reach (1.4 m from his mark, a dive's 0.9 m and the arms) bends that last bit into them: at most a few
  // tenths of a metre over the last 2.5 m, after the sim has ended the ball
  const lim = F.x0 + clamp(b.x - F.x0, -1.4, 1.4), fix = lim - b.x; if (fix) pts.forEach((p, i) => { p[0] += fix * (i + 1) / pts.length; });
  const tArr = t, at = tt => { const k = Math.min(pts.length - 1, Math.max(0, Math.round(tt / dt) - 1)); return pts[k] || [S.ball.x, S.ball.y, S.ball.z]; };
  return { S, tArr, at, bx: lim }; }
const RETURN_AFTER_S = 0.4, RETURN_SPEED = 1.45, RETURN_SNAP_M = 14; // v25 between-ball return: start after the play settles, a brisk walk (walk_brisk at its own pace), snap beyond this; pacing: the run-up pre-roll gives the rest of the way time
// the walk-in (Nelson 2026-10-24, "the rabbits wiggle a lot on their walk-in"): a brisk walk at walk_brisk's own pace, eased in and out
// over WALK_EASE s; the carry back to the mark goes at one of the calm gaits' own paces (walk, walk_brisk, stride, sprint: CALM_GAITS)
const WALK_IN_SPEED = 1.45, WALK_EASE = 0.5, WALK_SWAY = 0.35, CALM_GAITS = ['walk', 'walk_brisk', 'stride', 'sprint'], CALM_PACE = [0.64, 1.45, 3.04, 4.94];
const calmPaces = () => { const m = rigReady() && rigMeta().clips; return CALM_GAITS.map((n, i) => (m && m[n] && m[n].speed ? m[n].speed * SCOUT_SCALE : CALM_PACE[i])); };
// the distance walked by t (s) of a walk of D (m) over T (s): a flat speed with half-cosine ramps of tau at each end (the speed is smooth)
function walkDist(t, T, D) { if (T <= 0 || D <= 0) return t > 0 ? D : 0; const tau = Math.min(WALK_EASE, T / 2), v = D / (T - tau), tt = clamp(t, 0, T);
  const up = u => v * (u / 2 - tau / (2 * Math.PI) * Math.sin(Math.PI * u / tau)); // the distance over the first u (s) of the ramp up
  return tt < tau ? up(tt) : tt <= T - tau ? v * tau / 2 + v * (tt - tau) : D - up(T - tt); }
// v33 the gather kind's clip, its gather (or contact) and release event times (scout_anims.json): the clip runs from its gather event on the
// sim's gather to its release event on the sim's release (stretched or squeezed), then at its own pace
export const GATHER_CLIP = { attack: { k: 'g_attack', g: 0.3, r: 0.833 }, flick: { k: 'g_flick', g: 0.233, r: 0.567 }, barrier: { k: 'g_barrier', g: 0.367, r: 1.633 },
  turn: { k: 'g_turn', g: 0.233, r: 0.967 }, dive: { k: 'g_dive', g: 0.4, r: 1.8 }, slide: { k: 'g_slide', g: 0.467, r: 1.5 } };
function gatherClipT(G, tg, rel) { return tg < 0 ? Math.max(0, G.g + tg) : tg <= rel ? G.g + tg * (G.r - G.g) / Math.max(0.05, rel) : G.r + (tg - rel); }
const PICKUP_REL = 0.1 + THROW_T.release - ACTIONS.pickup.lead; // 0.62 s: the pickup_throw clip's own gather -> release
// v31 the clip runs at the sim's release time for the gather kind: slowed or sped up from the gather to the release, its own pace after
function warpPickup(ta, g) { const L = ACTIONS.pickup.lead; if (!g || ta <= L) return ta; return ta < L + g ? L + (ta - L) * PICKUP_REL / g : L + PICKUP_REL + (ta - L - g); }
// pacing between balls (Nelson 2026-11-01, "slow down the pacing a bit so fielders can naturally get back to position, especially between
// overs"): the field goes back at a calm pace, at most SETTLE_PACE (the stride), and main.js holds the run-up (HK.__preRoll.hold)
// until it can (fieldDir.settleNeed); a fielder still farther than that reach is moved nearer in a camera cut only
export const SETTLE_PACE = 3.0, ACTOR_BACK_S = 1.2;
const CUT_NEAR = 5, CATCH_UP = 9.0, KEEPER_STEP = 0.95, KEEPER_DIVE_AT = 0.6; // m/s: back to the mark during the run-up (the pace that gets him there 0.3 s before the release, from an easy jog to the sprint clip's own pace, never more); a chaser closing on the sim's spot; the keeper's step across to the ball's line (m/s) and the line he dives for (m)
// the time a fielder has to his mark on a new ball S: the hold, then the run-up's walk-in to the set (0.84 of the visible run-up)
function settleTime(S) { const pr = typeof window !== 'undefined' && HK.__preRoll, mine = pr && pr.S === S; return (mine ? pr.hold || 0 : 0) + 0.84 * (S.releaseTick / S.C.hz + (mine ? pr.dur : 0)); }
export function createFieldDirector(scene, C0, Sim, t3, blobFn) {
  const team = C0.fielders.map(([n]) => { const f = buildFielder({ keeper: n === 'keeper' }); f.name = n; scene.add(f.group); f.shadow = blobFn ? blobFn(0.42, 0.33) : null; if (f.shadow) scene.add(f.shadow); return f; });
  { const CF = C0.castField || {}; team.forEach((f, i) => { if (!f.rig) return; // v27.3 the fielding side's items (config castField)
    setRabbitLook(f.rig, fielderLook(i)); // each fielder's own fur tone and build (src/looks.js; no draw call)
    if (rigTouch()) return; /* phones: the bowler's item only (the 40-call guideline) */ if (f.keeper) castItemOn(f.rig, CF.keeper, THREE); else if (CF.fielders && CF.fielders.length) castItemOn(f.rig, CF.fielders[i % CF.fielders.length], THREE); }); }
  let curS = null, plan = null, job = null, pre = null, post = 0, lastTick = -1, stepM = 4, vis = null, wall = 0; // stepM: the sim ticks the last frame stepped
  const PLAN_STEPS = 600; // the look ahead's sim steps a frame (2026-10-31: in one go it was a 60-140 ms task on a phone, 600 is about 12 ms there); main.js's run read waits while it runs (HK.__planBusy). From the swing to the hit it steps PRE_STEPS a frame (fieldplan.js planAdopt)
  const PRE_STEPS = 250;
  const plans = new WeakMap(); let events = [], emitted = 0, lastNow = -1;
  // Audio/behaviour hooks: deterministic schedule in sim seconds (from S.tick / plan.finishTick), emitted once when the visual clock passes them.
  // Listen with window.addEventListener('scout-fielder', e => e.detail) or read HK.__FIELD_EVENTS. detail = { type, t, fielder, name, x, y }.
  function schedule(S, C) { const hz = C.hz, rel = S.releaseTick / hz, ev = [];
    S.fielders.forEach((F, i) => { if (i > 0 && !F.close) ev.push({ type: 'walkIn', t: rel * 0.12, fielder: i }); /* v25: close catchers stay crouched */ ev.push({ type: 'set', t: rel * 0.9, fielder: i }); });
    if (plan) { const fin = (plan.live ? plan.gatherTick : plan.finishTick) / hz, hit = plan.hitTick / hz; /* v32 the live ball: the gatherer's cues from his gather */ ev.push({ type: 'ballHit', t: hit, fielder: -1 });
      plan.chasers.forEach((c, i) => { if (c) ev.push({ type: 'chaseCall', t: hit + (S.fielders[i].react ?? (i <= 1 ? C.keeperReact : C.fielderReact)), fielder: i }); }); // v31 his own reaction
      const a = plan.actor, k = plan.kind;
      if (k === 'diveStop' || k === 'diveCatch') {
        ev.push({ type: 'diveStart', t: fin - ACTIONS.dive.lead, fielder: a }, { type: 'diveLand', t: fin, fielder: a });
        ev.push({ type: 'getUp', t: fin + (0.95 - ACTIONS.dive.lead), fielder: a });
      }
      if (k === 'slideStop' || k === 'slideMiss') {
        ev.push({ type: 'slideStart', t: fin - ACTIONS.slide.lead, fielder: a });
        if (k === 'slideStop') ev.push({ type: 'sweep', t: fin - ACTIONS.slide.lead + 0.45, fielder: a });
        ev.push({ type: 'getUp', t: fin - ACTIONS.slide.lead + 1.05, fielder: a });
      }
      if (/atch/.test(k)) {
        ev.push({ type: 'catch', t: fin, fielder: a }, { type: 'celebrate', t: fin + 0.55, fielder: a });
        if (k === 'keeperCatch' || k === 'keeperTake') ev.push({ type: 'gloveTake', t: fin, fielder: a });
      }
      if (k === 'keeperTake') ev.push({ type: 'gloveTake', t: fin, fielder: a });
      if (k === 'slideMiss') ev.push({ type: 'nearMiss', t: fin, fielder: a }, { type: 'groan', t: fin + 1.5, fielder: a });
      if (/diveCatch|diveStop/.test(k) && Math.abs(plan.lat || 0) > 1.2) ev.push({ type: 'nearMiss', t: fin - 0.05, fielder: a });
      // crow-hop lands just before cock on pickups; after get-up on dive/slide stops
      const W = k === 'pickup' && plan.releaseS ? plan.releaseS / PICKUP_REL : 1; // v31 the sim's release time for this gather kind
      const crowT = { pickup: (0.1 + THROW_T.hop - ACTIONS.pickup.lead) * W, diveStop: 1.85 + THROW_T.hop - 0.3 - ACTIONS.dive.lead, slideStop: 1.85 + THROW_T.hop - 0.3 - ACTIONS.slide.lead }[k];
      if (crowT !== undefined) ev.push({ type: 'crowHop', t: fin + crowT, fielder: a });
      const thr = plan.live ? (plan.released && plan.releaseTick != null ? plan.releaseTick / hz - fin : undefined) : { pickup: PICKUP_REL * W, diveStop: 1.85 + 0.44 - ACTIONS.dive.lead, slideStop: 1.85 + 0.44 - ACTIONS.slide.lead }[k];
      if (thr !== undefined) ev.push({ type: 'throw', t: fin + thr, fielder: a }, { type: 'throwArrive', t: plan.live && plan.arriveTick != null ? plan.arriveTick / hz : fin + thr + Math.hypot(plan.ball[0] - plan.throwTo[0], plan.ball[1] - plan.throwTo[1]) / (plan.throwSpeed || C.throwSpeed), fielder: plan.throwTo[1] > 0 ? 0 : -2 });
      for (const m of plan.misfields || []) ev.push({ type: 'misfield', kind: m.kind, t: m.tick / hz, fielder: m.fielder }, { type: 'groan', t: m.tick / hz + 0.5, fielder: m.fielder });
      if (plan.backer && plan.backer.i >= 0) ev.push({ type: 'backerUp', t: fin + 0.3, fielder: plan.backer.i });
      if (plan.edge) { ev.push({ type: 'edge', t: plan.hitTick / hz, fielder: -1, thin: plan.edge.thin, side: plan.edge.side }); for (const q of plan.edge.near) ev.push({ type: 'edgePast', t: q.t, fielder: q.i, d: q.d }); } // v29 cues for the sound and the camera
      if (plan.overthrow && thr !== undefined) { const ta = fin + thr + Math.hypot(plan.ball[0] - plan.throwTo[0], plan.ball[1] - plan.throwTo[1]) / (plan.throwSpeed || C.throwSpeed); ev.push({ type: plan.overthrow.stopped ? 'backerSave' : 'overthrow', t: ta, fielder: plan.backer ? plan.backer.i : -1, boundary: !!plan.overthrow.boundary }); }
      if (plan.drop) { const dt0 = plan.drop.tick / hz; ev.push({ type: 'drop', t: dt0, fielder: plan.drop.fielder, catchType: plan.drop.type, pDrop: plan.drop.p }, { type: 'groan', t: dt0 + 0.85, fielder: plan.drop.fielder }); }
      if (k === 'runCatch' || k === 'highCatch' || k === 'boundaryCatch') ev.push({ type: k, t: fin, fielder: a });
      if (k === 'six') ev.push({ type: 'groan', t: fin, fielder: -1 }); }
    return ev.sort((x, y) => x.t - y.t).map(e => ({ ...e, t: +e.t.toFixed(4), name: e.fielder >= 0 ? S.fielders[e.fielder].n : null })); }
  function reset(S) { const prevVis = vis; curS = S; plan = null; job = null; pre = null; events = []; post = 0; vis = S.fielders.map(F => ({ x: F.x, y: F.y }));
    // v25: carry each fielder's last visual spot into the next ball so they jog back to their mark instead of snapping (far ones snap)
    // pacing: after a camera cut (main.js newBall, HK.__cutS) a fielder farther than CUT_NEAR from his mark stands CUT_NEAR away on his line
    // (2026-11-01) with the hold: what SETTLE_PACE covers before the set is walked where you can see it; only beyond that is the cut used
    const cut = HK.__cutS === S, reach = SETTLE_PACE * settleTime(S), near = Math.max(CUT_NEAR, reach - 1), snapM = Math.max(RETURN_SNAP_M, reach);
    team.forEach((f, i) => { const F0 = S.fielders[i]; let pv = prevVis && prevVis[i]; if (cut && pv && F0) { const ddx = pv.x - F0.x0, ddy = pv.y - F0.y0, dd = Math.hypot(ddx, ddy); if (dd > near) pv = { x: F0.x0 + ddx / dd * near, y: F0.y0 + ddy / dd * near }; }
      f.carry = pv && F0 && HK.__fieldHome !== S && Math.hypot(pv.x - F0.x0, pv.y - F0.y0) < snapM ? { x: pv.x, y: pv.y } : null; /* a new game: set at once (main.js fieldHome) */ if (f.carry) vis[i] = { x: pv.x, y: pv.y }; }); team.forEach(f => { f.first = true; const F0 = S.fielders[team.indexOf(f)]; f.heading = Math.atan2(-(C0.stumpsY - F0.y), -F0.x); f.act = null; }); }
  const F_y = (S, f) => S.fielders[team.indexOf(f)].y;
  function update(S, C, dtReal, opt = {}) {
    if (S !== curS) reset(S);
    if (S.tick > lastTick && lastTick >= 0 && S.tick - lastTick <= 64) stepM = S.tick - lastTick; lastTick = S.tick;
    wall += dtReal; const hz = C.hz, tSim = S.tick / hz, rel = S.releaseTick / hz;
    if (fdone(S)) post = opt.post !== undefined ? opt.post : post + dtReal * (opt.timeScale === undefined ? 1 : opt.timeScale); else post = 0;
    const rk = S.run ? (S.run.called ? 1 : 0) + ':' + (S.run.intent | 0) : ''; // the run calls so far
    // the look ahead runs over frames (PLAN_STEPS a frame; at the gather it finishes at once): the plan from contact, and again from the
    // tick a run is called. Until it is ready the field keeps its last plan (none from contact: the fielders hold their set a frame or two)
    // the swing: the look ahead starts. Its copy steps to the contact, then to the tick the hit frame will end on (this frame's steps), where
    // the run read's own look ahead branches off (Sim.gatherJob: Run pressed after the read's delay), then on to the ball's end
    if (!S.hit && !pre && S.bat && S.bat.swing && S.phase !== 'done') pre = { J: planJob(S, true), inN: S.__inN | 0 };
    if (pre && !S.hit) { const J = pre.J, T = J.T; let b = PRE_STEPS;
      while (b > 0 && !T.hit && T.phase !== 'done') { planRun(Sim, J, 1); b--; }
      if (T.hit && pre.tH == null && Sim.gatherJob) { const m = Math.max(1, stepM); pre.tH = S.tick + m * Math.max(1, Math.ceil((T.tick - S.tick) / m)); }
      if (pre.tH != null && !pre.read && T.tick <= pre.tH && b > 0) { const t0 = T.tick; planRun(Sim, J, b, pre.tH); b -= T.tick - t0; if (T.tick === pre.tH && T.phase === 'hit') pre.read = Sim.gatherJob(T, Sim.readDelay(T.C)); }
      if (pre.read) Sim.gatherStep(pre.read, PRE_STEPS); if (b > 0) planRun(Sim, J, b); }
    if (S.hit && !plan && !job && plans.get(S)) { plan = plans.get(S); events = schedule(S, C); }
    else if (S.hit && (job ? job.rk !== rk && !fdone(S) : !plan || (!fdone(S) && plan.rk !== rk))) { const J0 = !plan && pre && pre.inN === (S.__inN | 0) ? planAdopt(Sim, pre.J, S) : null; if (J0 && pre.read && Sim.seedRead) Sim.seedRead(S, pre.read); pre = null; job = { J: J0 || planJob(S), rk, first: !plan }; } // the read too, when its branch is this tick's and done // a run called while a look ahead runs: again from this frame, as the one-go plan did // v31: no re-plan after the gather (the throw is decided; a re-plan reset the drawn field) // a run called after contact changes the outcome (a shy, a run-out): plan again from now
    if (job && planRun(Sim, job.J, fdone(S) ? Infinity : PLAN_STEPS)) { plan = planBall(Sim, S, job.J); plan.rk = job.rk; plans.set(S, plan); events = schedule(S, C);
      if (!job.first) for (const e of events) if (e.t <= tSim + 1e-9) e.done = true; job = null; } // after a re-plan the cues already played stay played
    HK.__planBusy = !!job;
    if (!events.length || S !== curS) events = schedule(S, C);
    if (fdone(S) && !S.hit && S.debug.contact === 'EDGE' && !events.some(e => e.type === 'edge')) events.push({ type: 'edge', t: tSim, fielder: -1, thin: S.debug.edgeThin ?? 0, side: S.debug.edgeSide || null, playedOn: true, name: null }); // v29 a played-on edge has no hit (no plan): its cue all the same
    const tNow = fdone(S) && plan ? plan.finishTick / hz + post : tSim; // continuous visual clock (sim time, then extrapolated after the finish)
    const tHit = S.hit ? S.hit.tick / hz : null, sup = plan ? supportTargets(C, S, plan) : null, dtv = opt.dtVis !== undefined ? opt.dtVis : dtReal;
    const ballSim = S.ball, ballW = t3(ballSim.x, ballSim.y, Math.max(0.06, ballSim.z)); let ballOverride = null;
    const striker = [0, C.stumpsY];
    team.forEach((f, i) => {
      const F = S.fielders[i], v = vis[i]; let pose = null, x = F.x, y = F.y, lookAt = ballW, desiredHead = null, extra = {}, act = null;
      const isActor = plan && plan.actor === i, keeper = i === 0, WI = C.fieldSets && C.fieldSets.walkIn, walkM = keeper || F.close ? 0 : WI ? (F.kind === 'deep' ? WI.deep : WI.ring) : 3.2;
      // ---- pre-delivery: walk in with the bowler, set at release ----
      if (!S.hit) {
        const pr = HK.__preRoll, preT = pr && pr.S === S ? pr.dur : 0, tv = tSim + preT - (pr && pr.S === S && S.phase === 'runup' ? pr.left : 0), relV = rel + preT; // the visible run-up (main.js PRE_ROLL)
        // the walk from p 0.12 to the set (p 0.84): walkM, or what the brisk walk covers in that time (a short run-up, a short walk-in)
        const p = clamp(tv / relV, 0, 1.2), wT0 = 0.12 * relV, wT = 0.72 * relV, wD = Math.min(walkM, WALK_IN_SPEED * Math.max(0, wT - Math.min(WALK_EASE, wT / 2)));
        const walk = wD - walkDist(tv - wT0, wT, wD), dx = F.x0 - striker[0], dy = F.y0 - striker[1], l = Math.hypot(dx, dy) || 1;
        x = F.x0 + dx / l * walk; y = F.y0 + dy / l * walk; desiredHead = Math.atan2(-(striker[1] - y), striker[0] - x);
        let speed = (walkDist(tv - wT0 + 0.01, wT, wD) - walkDist(tv - wT0, wT, wD)) / 0.01;
        if (f.carry) { const dx0 = x - v.x, dy0 = y - v.y, l0 = Math.hypot(dx0, dy0), need = l0 / Math.max(0.3, wT0 + wT - tv + (pr && pr.S === S ? pr.hold || 0 : 0)), P = calmPaces(); // there by the set (the hold included)
          // one calm gait at its own pace (10 percent either way), chosen once and only changed up: a pace that hunts makes the legs hunt too
          let g = f.carry.g ?? -1; if (g < 0 || need > P[g] * 1.1) { g = P.findIndex(c => c * 1.1 >= need); if (g < 0) g = P.length - 1; f.carry.g = g = Math.max(g, f.carry.g ?? -1); }
          const cs = clamp(need, P[g] * 0.9, g === P.length - 1 ? P[g] : P[g] * 1.1), st0 = Math.min(l0, cs * dtv), cx = l0 > 1e-6 ? v.x + dx0 / l0 * st0 : x, cy = l0 > 1e-6 ? v.y + dy0 / l0 * st0 : y; // never faster than the sprint
          speed = dtv > 0 ? st0 / dtv : cs; x = cx; y = cy; if (l0 - st0 < 0.05) f.carry = null; const cw = f.carry ? 0 : 1; // the rig gets the body's own speed (it got the walk-in point's)
          desiredHead = Math.atan2(-(y - v.y) || -(striker[1] - y), (x - v.x) || (striker[0] - x)); if (cw > 0.8) desiredHead = Math.atan2(-(striker[1] - y), striker[0] - x); }
        f.phase += speed * dtv / 0.55; f.speed = speed; // current at the hit (the after-contact smoothing starts from it, not from the last ball's end)
        const setW = F.close ? sm(0.55, 0.85, p) : sm(0.84, 1.0, p); // v25: close catchers are crouched before the bowler reaches the crease
        pose = keeper ? mix(POSE.stand, mix(POSE.squat, POSE.glovePresent, 0.35), sm(0.55, 0.9, p)) : speed > 0.6 ? locoPose(speed, f.phase) : mix(mix(POSE.stand, locoPose(speed, f.phase), sm(0.02, 0.3, speed)), POSE.ready, setW); // still on his way (a late carry back): a run, not the ready crouch sliding
        pose._calm = true; // the walks: walk and walk_brisk, no jog
        // a ball through to him: from the pitch on he reads its line. Near him he steps across (under 1 m/s, the crouch's feet hold) and the
        // gloves reach the rest; wider than KEEPER_DIVE_AT he dives for it (dive_catch_L / _R, its contact on the ball's arrival). It was a
        // slide across at 5 m/s in the crouch. Times on his own clock, as the sim's tick stops when the ball is dead
        if (keeper && S.phase === 'flight' && ballSim.vy > 0 && ballSim.y > C.stumpsY - 6 && dtv > 0 && !(f.kd && f.kd.S === S)) {
          const tArr = Math.max(0, F.y0 - ballSim.y) / ballSim.vy, off = clamp(ballSim.x + ballSim.vx * tArr - F.x0, -1.4, 1.4);
          if (Math.abs(off) > KEEPER_DIVE_AT) f.kd = { S, side: Math.sign(off), reach: clamp(Math.abs(off) - 0.9, 0.2, 0.5), e: 0, /* the dive travels reach + 0.4 m (0.9 at most, clear of the slip); the arms take the rest */ start: tArr - ACTIONS.dive.lead };
          else x = v.x + clamp(F.x0 + off - v.x, -KEEPER_STEP * dtv, KEEPER_STEP * dtv); }
        const kd = keeper && f.kd && f.kd.S === S ? f.kd : null; if (kd) kd.e += dtv;
        if (keeper && S.phase === 'flight') pose = mix(POSE.glovePresent, POSE.gloveTake, sm(0.25, 1.35, ballSim.z) * sm(5, 0, Math.abs(ballSim.y - C.stumpsY)));
        lookAt = S.phase === 'flight' ? ballW : t3(0.5, -C.stumpsY, 2.0);
        // v25: keeper standing back (or up) takes the ball the batter didn't hit. The sim ends the ball 3.5 m behind the stumps; the
        // visual carries it on (same gravity / bounce) into the gloves wherever the keeper stands, and he shuffles across to it.
        if (keeper && fdone(S) && S.result && /^(beaten|left|STUMPED)/.test(S.result.how || '')) {
          const kf = f.kflight && f.kflight.S === S ? f.kflight : (f.kflight = keeperFlight(S, C, F)); const tA = kf.tArr, ta = post - tA + ACTIONS.keeper.lead;
          y = F.y0; if (!kd) { x = F.x0 + clamp(kf.bx - F.x0, -1.6, 1.6) * sm(-0.45, -0.05, post - tA); if (dtv > 0) x = v.x + clamp(x - v.x, -KEEPER_STEP * dtv, KEEPER_STEP * dtv); }
          if (kd) extra.kHold = kd.e - kd.start > ACTIONS.dive.lead; // the dive's own pose and travel below
          else if (ta >= 0) { const r = actionPose('keeper', ta, { from: POSE.glovePresent }); pose = r.pose; extra.impact = r.impact || 0; extra.kHold = ta > 0.15; } else pose = mix(mix(POSE.squat, POSE.glovePresent, 0.35), POSE.glovePresent, sm(-0.6, -0.1, post - tA));
          extra.kBall = post < tA ? kf.at(post) : null; const kb = extra.kBall || kf.at(tA); lookAt = post < tA + 0.35 ? t3(kb[0], kb[1], Math.max(0.06, kb[2])) : t3(0, C.stumpsY - 4, 1.2); /* the ball into the gloves (the sim's ball stopped 3.5 m short), a glance at it, then back up the pitch */ desiredHead = Math.atan2(-(striker[1] - y), striker[0] - x);
        }
        // the rig: the keeper's stance is his own clip, by where the sim stands him (keeper_up up to the stumps, keeper_crouch standing back);
        // the take of a missed ball (the 'keeper' action) is keeper_take. The old squat pose would always pick keeper_up.
        if (kd && kd.e >= kd.start) { const r = actionPose('diveCatch', kd.e - kd.start, { side: -kd.side, reach: kd.reach, from: POSE.glovePresent }); pose = r.pose; x = F.x0 + kd.side * (r.dx || 0); extra.impact = r.impact || 0; lookAt = extra.kBall ? lookAt : t3(x, F.y0 - 6, 0.8); }
        if (keeper && pose._kind !== 'stand' && pose._kind !== 'diveCatch') { if (pose._kind !== 'keeper') { pose._kind = 'keeper'; pose._t = null; } pose._up = !!F.up; }
      } else {
        // ---- after contact ----
        const chasing = F.chase || (plan && plan.chasers[i]);
        if (S.phase !== 'done') f.coast = null;
        // primary uses sim chase; second chaser keeps jogging visually toward the ball after finish so they don't freeze mid-stride
        if (chasing && !(fdone(S) && !isActor && plan)) { const bx0 = v.bx ?? v.x, by0 = v.by ?? v.y, dx = F.x - bx0, dy = F.y - by0, l = Math.hypot(dx, dy), st = Math.min(l, CATCH_UP * dtv); // the sim's spot; a fielder still on his way there closes at CATCH_UP, never a jump (from his base spot: a dive's own offset is added below)
          if (l > 0.02 && dtv > 0) { x = bx0 + dx / l * st; y = by0 + dy / l * st; } else { x = F.x; y = F.y; } }
        else if (chasing && S.phase === 'done' && !isActor && plan && post < 2.2) { // v31 the play is over: he brakes to a stop on his line (it ran him to the gather spot)
          f.coast = Math.max(0, (f.coast ?? f.speed) - 7 * dtv); x = v.x + Math.cos(f.heading) * f.coast * dtv; y = v.y - Math.sin(f.heading) * f.coast * dtv;
        } else if (sup && sup[i]) { const [tx, ty] = sup[i], bx0 = v.bx ?? v.x, by0 = v.by ?? v.y, dx = tx - bx0, dy = ty - by0, l = Math.hypot(dx, dy), st = Math.min(l, (S.phase === 'done' ? 6.5 : CATCH_UP) * dtv); /* v31 follows the sim's body, from his base spot (2026-11-10: from the drawn spot a dive's offset was added again each frame, a 30 m/s slide off the field after the pickup) */ x = bx0 + (l > 1e-6 ? dx / l * st : 0); y = by0 + (l > 1e-6 ? dy / l * st : 0); }
        if (isActor && plan.kind !== 'none' && plan.kind !== 'six') {
          const map = { runCatch: 'runCatch', highCatch: 'highCatch', boundaryCatch: 'boundaryCatch', diveCatch: 'diveCatch', diveStop: 'dive', slideStop: 'slide', slideMiss: 'slideMiss', pickup: 'pickup', catch: 'catch', keeperCatch: 'keeper', keeperTake: 'keeper' }, kind = map[plan.kind];
          const A = ACTIONS[kind === 'diveCatch' ? 'dive' : kind] || ACTIONS.pickup, tStart = (plan.live ? plan.gatherTick : plan.finishTick) / hz - A.lead, ta = tNow - tStart;
          if (ta >= 0) act = { kind, ta: kind === 'pickup' ? warpPickup(ta, plan.releaseS) : ta, tStart };
        }
        // v32 the keeper takes a live throw over the stumps (the sim's take tick)
        if (keeper && plan && plan.live && plan.collector === 0 && plan.takeTick != null && !act) { const tS = plan.takeTick / hz - ACTIONS.keeper.lead, ta = tNow - tS; if (ta >= 0 && ta < ACTIONS.keeper.len) act = { kind: 'keeper', ta, tStart: tS }; }
        // dropped catch: the dropper plays the spill (or a dive that doesn't hold) until the loose ball is gathered
        if (plan && plan.drop && plan.drop.fielder === i) {
          const dk = plan.drop.type === 'diving' ? 'diveDrop' : 'drop', A = ACTIONS[dk], tStart = plan.drop.tick / hz - A.lead, ta = tNow - tStart;
          if (ta >= 0 && ta < A.len && !(isActor && act)) act = { kind: dk, ta, tStart };
        }
        // v19 misfield: the fielder plays the fumble / through-the-legs / bobble at the sim's misfield tick, then chases (locomotion)
        if (plan && plan.misfields && !act) for (const m of plan.misfields) if (m.fielder === i) { const mk = /through/.test(m.kind) ? 'through' : m.kind, A = ACTIONS[mk], tStart = m.tick / hz - A.lead, ta = tNow - tStart;
          if (ta >= 0 && ta < A.len) act = { kind: mk, ta, tStart }; }
        // v19 backing-up: after the gather the backer runs to the line of the throw behind the stumps and crouches; the deeper helper covers behind the chaser
        if (plan && fdone(S) && !act) {
          const goTo = (tx, ty, spd) => { const dx = tx - v.x, dy = ty - v.y, l = Math.hypot(dx, dy), st = Math.min(l, spd * dtv); x = v.x + (l > 1e-6 ? dx / l * st : 0); y = v.y + (l > 1e-6 ? dy / l * st : 0); return l; };
          if (plan.helper && plan.helper.i === i && post < 4) goTo(plan.helper.to[0], plan.helper.to[1], 5.5);
          if (plan.backer && plan.backer.i === i) { const l = goTo(plan.backer.to[0], plan.backer.to[1], 6.0);
            if (l < 0.4) { f.backT = (f.backT || 0) + dtv; const ot = plan.overthrow; act = { kind: 'backerCollect', ta: f.backT, collect: ot && ot.stopped ? 0.6 : null }; } else f.backT = 0; }
        }
        // v25: between balls, once the play is over, everyone but the actor jogs back toward their mark (the next ball's run-up finishes the trip)
        // (2026-11-01) the fielder with the ball too, once he has it in hand: it goes back with him, never stands far out until the next ball
        const returning = fdone(S) && plan && post > (isActor ? ACTOR_BACK_S : RETURN_AFTER_S) && !act && !(plan.backer && plan.backer.i === i);
        if (returning) { const dx = F.x0 - v.x, dy = F.y0 - v.y, l = Math.hypot(dx, dy), st = Math.min(l, clamp(l / 4, RETURN_SPEED, SETTLE_PACE) * dtv); if (l > 0.3) { x = v.x + dx / l * st; y = v.y + dy / l * st; } else { x = v.x; y = v.y; } } // a walk, a jog when far (back in about 4 s, never above SETTLE_PACE); there, he stands (2026-11-09: within 0.3 m the branch above pulled him back toward the sim's body each frame, a run on the spot)
        const prevSpeed = f.speed;
        if (!act) { // locomotion from visual displacement
          const sp = dtv > 0 ? Math.hypot(x - v.x, y - v.y) / dtv : prevSpeed; f.speed = lerp(prevSpeed, sp, 1 - Math.exp(-dtv * 25));
          f.phase += f.speed * dtv / lerp(0.55, 1.15, sm(1, 7, f.speed)) * Math.PI;
          const watching = fdone(S) && plan && /CAUGHT/.test(plan.result.how) && Math.hypot(x - plan.ball[0], y - plan.ball[1]) < 30;
          const secondChase = chasing && !isActor;
          pose = f.speed > 0.25 ? locoPose(f.speed, f.phase) : (tNow - tHit < 0.6 && !keeper ? POSE.ready : keeper ? mix(POSE.ready, POSE.stand, sm(0.3, 1.0, tNow - tHit)) : POSE.stand);
          // v33 the first step from the ready crouch (field_start, its push at 0.17 s), and a fielder left out of the play watches it (field_watch)
          if (S.phase !== 'done' && F.react != null) { const ts = tNow - tHit - F.react; if (ts >= 0 && ts < 0.35 && (F.spd || 0) > 0.3) { let dh = Math.atan2(Math.sin(F.h - (f.startH ?? F.h)), Math.cos(F.h - (f.startH ?? F.h))); pose = Object.assign({}, pose, { _kind: 'fieldStart', _t: ts, _side: dh >= 0 ? -1 : 1 }); } else if (ts < 0) f.startH = F.h; }
          if (F.role === 'set' && f.speed < 0.25 && tNow - tHit > 0.6 && !keeper && !(S.phase === 'done' && plan && /CAUGHT/.test(plan.result.how))) pose = Object.assign({}, pose, { _kind: 'watch', _t: null });
          if (returning) pose._calm = true; // the walk back to his mark
          if (watching && post > 0.4) pose = Object.assign(celebratePose(post + i * 0.37), { _kind: 'celebrate', _t: post - 0.4 });
          if (f.speed > 0.35 || secondChase) desiredHead = Math.atan2(-(y - v.y) || -(plan ? plan.ball[1] - y : 0), (x - v.x) || (plan ? plan.ball[0] - x : 1));
          if (S.phase !== 'done' && F.h != null && (F.spd || 0) > 0.2) { desiredHead = -F.h; f.simHead = true; } else f.simHead = false; // v31 the sim body's heading (turn rate limited there)
          if (S.phase === 'done' && plan && plan.kind === 'slideMiss' && post > 0.6 && !chasing) pose = POSE.stand;
          if (S.phase === 'done' && plan && plan.kind === 'slideMiss' && isActor && post > 1.4) pose = mix(POSE.dejected, POSE.groan, sm(1.4, 1.9, post));
          const ep = plan && plan.edge && !isActor ? plan.edge.near.find(q => q.i === i) : null; // v29 a nick past him: a flinch at the ball, then hands on his head
          if (ep && tNow >= ep.t - 0.1 && tNow < ep.t + 2.2) { const te = tNow - ep.t; pose = Object.assign(mix(POSE.ready, POSE.groan, sm(0.15, 0.5, te) * (1 - sm(1.7, 2.2, te))), te > 0.15 && te < 1.9 ? { _kind: 'groan', _t: te - 0.15 } : {}); }
        } else {
          const side = (() => { const bx = plan.ball[0] - F.x, by = plan.ball[1] - F.y, hx = Math.cos(f.heading), hy = Math.sin(f.heading); const L3 = [-hy, hx], b3 = [bx, -by]; return (b3[0] * L3[0] + b3[1] * L3[1]) >= 0 ? 1 : -1; })();
          if (!f.act || f.act.kind !== act.kind) { f.act = { kind: act.kind, side, from: f.pose || POSE.ready, head: f.heading, x0: x, y0: y }; }
          const r = actionPose(act.kind, act.ta, { side: f.act.side, from: f.act.from, reach: clamp(Math.abs(plan.lat || 0.8) - 0.9, 0.2, 0.9), low: plan.ball[2] < 0.4, z: act.kind === 'drop' || act.kind === 'diveDrop' ? plan.drop.z : plan.ball[2], collect: act.collect });
          pose = r.pose; extra.lift = r.lift || 0; extra.impact = r.impact || 0; extra.impactSide = f.act.side; extra.phase = r.phase;
          // v33 the gather kind's own clip on the sim's gather and release (a dive with no throw: the dive stop that stays down)
          if (isActor && plan.gather && plan.gatherTick != null && /^(pickup|dive|slide)$/.test(act.kind)) { const G = GATHER_CLIP[plan.gather];
            if (G) { const tg = tNow - plan.gatherTick / hz, k = plan.gather === 'dive' && !(plan.live && plan.released) ? 'g_diveStop' : G.k; pose = Object.assign({}, pose, { _kind: k, _t: gatherClipT(G, tg, plan.releaseS || 0.75), _side: f.act.side }); } }
          if (keeper && act.kind === 'keeper' && plan.live && plan.collector === 0 && plan.takeTick != null) pose = Object.assign({}, pose, { _kind: 'keeperTakeBreak', _t: 0.3 + (tNow - plan.takeTick / hz), _side: f.act.side });
          const hx = Math.cos(f.act.head), hy = Math.sin(f.act.head); // three-space heading at action start
          const lx = -hy * (r.dx || 0) * f.act.side + hx * (r.dy || 0), ly = hx * (r.dx || 0) * f.act.side + hy * (r.dy || 0); // three offset
          v.bx = x; v.by = y; x += lx; y -= ly; desiredHead = f.act.head; f.speed = 0;
          // throw phase: crow-hop → plant → release; dive/slide get up first then throwPose
          const throwFrom = act.kind === 'pickup' ? 0.1 : act.kind === 'dive' ? 1.85 : act.kind === 'slide' ? 1.85 : null;
          if (throwFrom !== null && act.ta > throwFrom) { const tt = act.ta - throwFrom + (act.kind === 'pickup' ? 0 : 0.3); if (act.kind !== 'pickup') { pose = mix(POSE.stand, throwPose(tt), sm(0, 0.18, act.ta - throwFrom)); pose._kind = 'pickup'; pose._t = 0.1 + tt; } // the rig: the throw part of pickup_throw
            const [tx, ty] = plan.throwTo; desiredHead = Math.atan2(-(ty - y), tx - x); f.act.throwAt = f.act.throwAt || null;
            const relT = THROW_T.release - (act.kind === 'pickup' ? 0 : 0.3);
            if (act.ta - throwFrom >= relT) { if (!f.act.rel) f.act.rel = { p: null }; }
            extra.throw = { tt, relT, target: plan.throwTo, since: act.ta - throwFrom - relT }; }
          if (r.ballInHand) extra.holdBall = true;
          // the eyes on the ball only while it comes to him; with it in his hands he looks where it goes: the throw's target, or after a
          // catch or a take up the pitch (Nelson 2026-10-24: holding the ball they looked down at it)
          lookAt = !(r.ballInHand || extra.throw) ? t3(plan.ball[0], plan.ball[1], Math.max(0.1, plan.ball[2]))
            : throwFrom !== null ? t3(plan.throwTo[0], plan.throwTo[1], 1.0) : keeper ? t3(0, C.stumpsY - 6, 1.2) : t3(0, C.stumpsY - 1.2, 1.0);
        }
        if (fdone(S) && !act && f.speed < 0.3) desiredHead = desiredHead === null ? Math.atan2(-(plan.ball[1] - y), plan.ball[0] - x) : desiredHead;
        if (desiredHead === null && f.speed < 0.3) desiredHead = Math.atan2(-(ballSim.y - y), ballSim.x - x);
      }
      if (!act) { v.bx = x; v.by = y; } v.x = x; v.y = y;
      if (desiredHead !== null) { let d = desiredHead - f.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); f.heading += d * (1 - Math.exp(-dtv * (act || f.simHead ? 20 : 9))); }
      // smooth pose blending (critically damped toward target; actions already blend internally so follow them tightly)
      const k = 1 - Math.exp(-dtv * (act ? 30 : 12)); f.pose = f.pose && dtv > 0 ? mix(f.pose, pose, k) : pose; for (const t of ['_kind', '_t', '_speed', '_side', '_up', '_calm', '_clip', '_layer']) f.pose[t] = pose[t]; // smoothing keeps the target's action (the rig plays its clip)
      const wp = t3(x, y, 0); const show = !(opt.hideBehind && !HK.__showBehind && !S.hit && F.y > C.stumpsY - 0.5); f.group.visible = show && opt.live !== false; if (f.shadow) f.shadow.visible = f.group.visible;
      if (!f.group.visible) { f.hid = true; return; }
      if (f.hid) { f.hid = false; f.pose._fade = 1; } // back in view (the keeper view's cut): the rig cuts to his clip, no blend from the clip it held while he was hidden
      applyFielderPose(f, f.pose, wp, f.heading, dtv, { lookAt, lift: extra.lift || 0, time: tNow + i, impact: extra.impact || 0, impactSide: extra.impactSide || 0 });
      f.lookAt = lookAt; f.held = !!(isActor && (extra.holdBall || extra.throw)); // for the checks (tools/live_fixes_check.mjs look)
      // the shadow follows the hips that are drawn: the rig's own (the old skeleton is no longer updated, so its hips stay at the pitch centre)
      if (f.shadow) { f.shadow.position.set(f.group.position.x, f.group.position.y, 0.02); const hipW = V(); ((f.rig && f.rig.bones.hips) || f.bones.hips).getWorldPosition(hipW); f.shadow.position.x = hipW.x; f.shadow.position.y = hipW.y; f.shadow.scale.setScalar(1 + (f.group.position.z > 0.05 ? 0.1 : 0)); }
      const liveHold = plan && plan.live && S.field && (S.field.state === 'held' || S.field.state === 'dead') && S.field.holder === i; // v32 the sim holds it: in his paws
      if (liveHold) ballOverride = handWorld(f, 'R').lerp(handWorld(f, 'L'), 0.5);
      if (isActor && S.phase === 'done' && !(plan.live && plan.released) && (extra.holdBall || extra.throw)) {
        const hand = handWorld(f, 'R');
        if (extra.throw && extra.throw.since > 0) { const st = extra.throw.since, [tx, ty] = extra.throw.target, start = f.act.relPos || (f.act.relPos = hand.clone()), spd = plan.throwSpeed || C.throwSpeed;
          // the one who takes it at that end: the keeper's gloves, or the bowler's paw on his walk back (Nelson 2026-10-26: "the ball still
          // freezes on the wicket": a return stopped in the air at a fixed point by the stumps, where nobody stood)
          const K0 = team[0], BW = HK.__bowlerDir && HK.__bowlerDir.f, catcher = ty > 0 ? (K0 && K0 !== f && K0.group.visible ? handWorld(K0, 'R').lerp(handWorld(K0, 'L'), 0.5) : null) : (BW && BW.group.visible ? handWorld(BW, 'R') : null);
          const end = plan.shy === false && catcher ? catcher : t3(tx, ty, plan.shy === false ? 1.1 : (plan.shyZ ?? 0.9));
          const flight = start.distanceTo(end) / spd, u = clamp(st / flight, 0, 1); ballOverride = start.clone().lerp(end, u); ballOverride.z += Math.sin(Math.PI * u) * (plan.shy === false ? Math.min(6, start.distanceTo(end) * 0.1) : Math.min(4, start.distanceTo(end) * 0.06)); // a return: into his hands, a higher arc
          if (plan.shy === false && catcher && st > flight) ballOverride = ty > 0 && K0 && K0 !== f && K0.group.visible ? handWorld(K0, 'R').lerp(handWorld(K0, 'L'), 0.5 * (1 - sm(0.25, 0.5, st - flight))) : catcher.clone(); // taken: it stays in his hands; the keeper's goes from both gloves to his right one (2026-11-10: once he stood still, the ball held at the middle of his two hands hung in the air between his legs)
          const OT = plan.overthrow; if (OT && st > flight) { const dir = end.clone().sub(start).setZ(0).normalize(), v0 = OT.v0 || C.throwSpeed * C.fieldErr.passKeep, a = C.rollDecel, Dm = OT.boundary ? 1e9 : OT.rollM != null ? OT.rollM : 5, /* v26.3: sim gives the pace past the stumps and where it was stopped */ tt = Math.min(st - flight, v0 / a), D = Math.min(Dm, v0 * tt - 0.5 * a * tt * tt);
            ballOverride = end.clone().addScaledVector(dir, Math.max(0, D)); ballOverride.z = 0.05;
            const BK = OT.stopped && plan.backer && plan.backer.i >= 0 ? team[plan.backer.i] : null; // stopped by the backer-up: it rolls on to him and he holds it (it lay still by the stumps)
            if (BK) { const hb = handWorld(BK, 'R'), along = Math.max(0, hb.clone().sub(end).setZ(0).dot(dir)), Dr = Math.max(D, Math.min(along, v0 * tt)); ballOverride = end.clone().addScaledVector(dir, Dr); ballOverride.z = 0.05;
              if (f.act.otHeld || hb.distanceTo(ballOverride) < 0.9) { f.act.otHeld = true; ballOverride = hb; } } }
          else if (plan.shy && st > flight) { const dir = end.clone().sub(start).setZ(0).normalize(), tt = st - flight; // past the stumps line: never stopped dead in the air there
            if (plan.hit) { // a direct hit: the wicket is broken (the striker's end has the physics stumps), the ball deflects on with a fifth of its pace
              if (!f.act.knocked) { f.act.knocked = true; if (ty > 0 && HK.__stumps && HK.__stumps.knock) HK.__stumps.knock(S, { x: tx, y: ty, z: plan.shyZ, vx: dir.x * spd, vy: -dir.y * spd, vz: 0 }); }
              const v0 = spd * 0.2, a = C.rollDecel, tq = Math.min(tt, v0 / a); ballOverride = end.clone().addScaledVector(dir, v0 * tq - 0.5 * a * tq * tq); ballOverride.z = Math.max(0.04, plan.shyZ - 4.9 * tt * tt); }
            else { const into = Math.min(1, tt / 0.12); if (catcher) ballOverride = end.clone().lerp(catcher, into); else { ballOverride = end.clone().addScaledVector(dir, 0.9 * into); ballOverride.z = lerp(end.z, 0.7, into); } } } } // by the stumps and on into the collector's hands (he keeps it)
        else if (extra.holdBall) { const hL = handWorld(f, 'L'); ballOverride = act && /catch|Catch|keeper/.test(act.kind) ? hand.clone().lerp(hL, 0.5) : hand; }
      }
      if (keeper && extra.kBall) ballOverride = t3(extra.kBall[0], extra.kBall[1], Math.max(0.058, extra.kBall[2])); else if (keeper && extra.kHold) ballOverride = handWorld(f, 'R').lerp(handWorld(f, 'L'), 0.5);
      if (isActor && S.phase !== 'done' && act && extra.holdBall && plan.kind !== 'slideMiss') { /* ball still live in the sim: leave it */ }
    });
    // v32 the live ball: the bowler holds it at his stumps; the wicket at the striker's end comes down on the sim's tick (a direct hit
    // knocks it, a take breaks it)
    if (plan && plan.live && S.field && (S.field.state === 'held' || S.field.state === 'dead') && S.field.holder === 'bowler') { const BW = HK.__bowlerDir && HK.__bowlerDir.f; if (BW && BW.group.visible) ballOverride = handWorld(BW, 'R'); }
    // a direct hit that ends the ball (a run-out): the ball goes on off the stumps at the sim's deflected pace, never frozen on them
    if (plan && plan.live && S.phase === 'done' && S.field && S.field.state === 'loose' && S.wicketDown && S.wicketDown.how === 'direct') { if (plan.hitPost == null) plan.hitPost = post; /* post runs from the gather: the ball's time is from the hit (2026-10-31), not a jump to where it stops */
      const B = S.ball, a = C.rollDecel, v = Math.hypot(B.vx, B.vy), th = post - plan.hitPost, t = Math.min(th, v / Math.max(0.1, a));
      if (v > 0.05) { const d = v * t - 0.5 * a * t * t; ballOverride = t3(B.x + B.vx / v * d, B.y + B.vy / v * d, Math.max(C.ballR, B.z + B.vz * th - 4.9 * th * th)); } }
    if (plan && plan.live && plan.wicketDown && plan.wicketDown.end === 0 && tNow >= plan.wicketDown.tick / hz && plan.knockedS !== S) { plan.knockedS = S;
      const B = S.ball, direct = plan.wicketDown.how === 'direct'; if (HK.__stumps && HK.__stumps.knock) HK.__stumps.knock(S, { x: 0.1, y: C.stumpsY, z: direct ? 0.4 : 0.7, vx: direct ? B.vx : 0.5, vy: direct ? B.vy : 1.5, vz: 0 }); } // sim velocities, as the shy knock below
    if (S.phase === 'done' && !S.hit && S.result && /^(LBW|NOT OUT)/.test(S.result.how || '')) { // off the pad: it drops and rolls a little toward the bowler, never hangs at the pad
      const B = S.ball, t = post, side = (S.seed & 1) ? 1 : -1, vx = -B.vx * 0.1 + 0.5 * side, vy = -B.vy * 0.12, k = 1.6, sx = (1 - Math.exp(-k * t)) / k;
      ballOverride = t3(B.x + vx * sx, B.y + vy * sx, Math.max(C.ballR, B.z + 0.6 * t - 4.9 * t * t)); }
    if (fdone(S) && plan && plan.kind === 'slideMiss') { const tt = Math.min(post, 1.4); const vx = plan.ballV[0], vy = plan.ballV[1]; ballOverride = t3(plan.ball[0] + vx * tt * (1 - tt / 3), plan.ball[1] + vy * tt * (1 - tt / 3), 0.06); }
    HK.__FIELD_EVENTS = events; if (tNow < lastNow - 1e-6) emitted = 0; lastNow = tNow;
    for (const e of events) if (!e.done && e.t <= tNow + 1e-9) { e.done = true; const f = team[e.fielder]; const d = { ...e, x: f ? f.group.position.x : 0, y: f ? -f.group.position.y : 0 }; delete d.done;
      if (typeof window !== 'undefined' && window.dispatchEvent) window.dispatchEvent(new CustomEvent('scout-fielder', { detail: d })); if (opt.onEvent) opt.onEvent(d); }
    return { ballOverride, plan, events };
  }
  // the mechanics bench (foot slip): each fielder's ground speed (m/s), its world position and its clip, weight and loop time; the rig
  // (root, bones) is there for the toes. Read only, nothing writes back. cycleSpeed: the ground speed the run cycle is timed to;
  // dirSpeed: the director's own estimate (not always the ground speed)
  HK.__fieldDbg = () => team.map(f => ({ name: f.name, cycleSpeed: f.pose && f.pose._kind === 'run' ? f.pose._speed || 0 : 0, dirSpeed: f.speed || 0, x: f.group.position.x, y: f.group.position.y, visible: f.group.visible,
    clip: f.rig ? f.rig.cur : null, weight: f.rig ? (f.rig.w[f.rig.cur] || 0) : 0, loopT: f.rig ? f.rig.runT ?? null : null, rig: f.rig || null }));
  // the farthest any fielder now stands from his mark on a new ball S (main.js newBall: the hold before the run-up)
  function settleNeed(S) { if (!vis) return 0; let d = 0; S.fielders.forEach((F, i) => { const v = vis[i]; if (v) d = Math.max(d, Math.hypot(v.x - (F.x0 ?? F.x), v.y - (F.y0 ?? F.y))); }); return d; }
  return { team, update, settleNeed, get plan() { return plan; } };
}
export const mixPose = mix, locoPoseExport = locoPose, makePose = P, divePoseExport = divePose;
// recolour/show the white-ball vest on every fielder-built rabbit under root (null colour = hide, i.e. Test whites)
export function setKit(root, color) { root.traverse(o => { if (o.userData && o.userData.kitVest) { o.visible = color != null; if (color != null) o.material.color.setHex(color); } }); }
