// Scout v21 "single-mesh": ONE continuous skinned body (SDF -> surface nets -> smoothed + re-projected), same 33-bone rig and
// bone names as scout.js so applyFrame()/anim.js drive it unchanged. Eyes only (small almond, no nose), solid #FF5408 (no white,
// no catchlights), no headband/helmet, no neck ring, shorter neck. Pads/gloves/bat = separate attached meshes, merged per material.
// Toggle in game: ?scoutmesh=1   (old procedural model stays the default)
import * as THREE from 'three';
import { BODY_S } from './anim.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addBattingKit, buildBat, furMats, toonGradient, EXPR, OUTLINE_LIGHT } from './scout.js';
import { toonOutline, charToon, TOK } from './toon.js';
import { addHeroKit } from './scout_kit.js';
import { SCULPT_DATA } from './scout_sculpt_data.js';
import { SCULPT_TEX } from './scout_sculpt_tex.js';
import { rigReady } from './rig.js';
// v25: the body is a Blender sculpt (sculpt/build.py: official-silhouette loft + 3D planes -> voxel remesh -> ~11k-tri retopo, LOD1 4.5k)
// with baked normal / AO / curvature maps. Same bones/rest pose/grips; skin weights computed here from the rig primitives. share build: v24 SDF body is default; ?sculpt=1 = sculpt.
const sculptParam = () => { try { return new URLSearchParams(location.search).get('sculpt') || ''; } catch (e) { return ''; } };
const b64 = (s, T) => { const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); };
function sculptGeo(lod) { const D = SCULPT_DATA[lod], g = new THREE.BufferGeometry(), nb = b64(D.nor, Int8Array), nor = new Float32Array(nb.length);
  for (let i = 0; i < nb.length; i++) nor[i] = nb[i] / 127;
  g.setAttribute('position', new THREE.BufferAttribute(b64(D.pos, Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(b64(D.uv, Float32Array), 2));
  g.setIndex(new THREE.BufferAttribute(b64(D.idx, Uint16Array), 1)); g.setAttribute('aEar', new THREE.BufferAttribute(Float32Array.from(b64(D.ear, Uint8Array)), 1)); g.normalizeNormals(); return g; }
let SCULPT_MAPS = null, mapsLeft = 3, mapsWait = [];
export const sculptReady = () => mapsLeft <= 0 || !SCULPT_MAPS ? Promise.resolve() : new Promise(r => mapsWait.push(r));
function sculptMaps() { if (SCULPT_MAPS || typeof document === 'undefined') return SCULPT_MAPS; const L = new THREE.TextureLoader(); SCULPT_MAPS = {};
  for (const n of ['normal', 'ao', 'curv']) { const t = L.load(SCULPT_TEX[n], () => { if (--mapsLeft <= 0) mapsWait.splice(0).forEach(f => f()); }); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; SCULPT_MAPS[n] = t; } return SCULPT_MAPS; }
export const SCULPT_EAR = SCULPT_DATA.ear;
// v24 hero pass: fur material (sheen, rim, fur-direction normal noise, light through the ears, tonal depth), sculpted brow / cheek planes /
// muzzle planes / set jaw, rabbit feet in spiked boots, hero kit (scout_kit.js), wet-but-not-white eyes. ?scoutq=low = Low quality fallback.
const qParam = () => { try { return new URLSearchParams(location.search).get('scoutq') || ''; } catch (e) { return ''; } };

export const MESH_NECK = 0.045; // head bone sits 4.5 cm lower than the original bind (old v21 drop = 3.5 cm)
const BONES = [
  ['root', null, [0, 0, 0]], ['hips', 'root', [0, 0.48, 0]], ['spine', 'hips', [0, 0.14, 0]], ['chest', 'spine', [0, 0.18, 0]], ['neck', 'chest', [0, 0.16, 0]], ['head', 'neck', [0, 0.05 - MESH_NECK, 0]], ['headTop', 'head', [0, 0.27, 0]],
  ...['L', 'R'].flatMap(s => { const k = s === 'L' ? 1 : -1; return [
    [`ear${s}0`, 'head', [0.055 * k, 0.22, -0.01]], [`ear${s}1`, `ear${s}0`, [0, 0.14, 0]], [`ear${s}2`, `ear${s}1`, [0, 0.14, 0]], [`ear${s}3`, `ear${s}2`, [0, 0.13, 0]],
    [`shoulder${s}`, 'chest', [0.12 * k, 0.09, 0.0]], [`upperArm${s}`, `shoulder${s}`, [0.035 * k, 0, 0]], [`lowerArm${s}`, `upperArm${s}`, [0, -0.23, 0]], [`hand${s}`, `lowerArm${s}`, [0, -0.22, 0]], [`handEnd${s}`, `hand${s}`, [0, -0.06, 0]],
    [`thigh${s}`, 'hips', [0.09 * k, -0.03, 0]], [`shin${s}`, `thigh${s}`, [0, -0.23, 0]], [`foot${s}`, `shin${s}`, [0, -0.21, 0]], [`toe${s}`, `foot${s}`, [0, -0.03, 0.1]] ]; }) ];

export function useScoutMesh() { try { return typeof location !== 'undefined' && new URLSearchParams(location.search).get('scoutmesh') !== '0'; } catch (e) { return true; } } // default ON (v21, Nelson picked face C); ?scoutmesh=0 = old procedural model
const GEO_CACHE = new Map();

// ---------- SDF helpers ----------
const smax = (a, b, k) => -smin(-a, -b, k);
function ellipR(c, r, a) { const e = ellip(new THREE.Vector3(), r), ca = Math.cos(a), sa = Math.sin(a); return (x, y, z) => { const px = x - c.x, py = y - c.y; return e(px * ca + py * sa, -px * sa + py * ca, z - c.z); }; }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function cone(a, b, ra, rb) { const ba = b.clone().sub(a), L2 = ba.lengthSq();
  return (x, y, z) => { const px = x - a.x, py = y - a.y, pz = z - a.z; const h = Math.max(0, Math.min(1, (px * ba.x + py * ba.y + pz * ba.z) / L2));
    return Math.hypot(px - ba.x * h, py - ba.y * h, pz - ba.z * h) - (ra + (rb - ra) * h); }; }
function ellip(c, r) { return (x, y, z) => { const qx = (x - c.x) / r[0], qy = (y - c.y) / r[1], qz = (z - c.z) / r[2], k0 = Math.hypot(qx, qy, qz), k1 = Math.hypot(qx / r[0], qy / r[1], qz / r[2]); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; }; }
// torso: original teardrop lathe profile; the part above the shoulders is compressed (shorter neck, no stalk)
const PROF = [[0, 0.18], [0.105, 0.20], [0.175, 0.26], [0.208, 0.34], [0.206, 0.42], [0.190, 0.52], [0.162, 0.62], [0.135, 0.72], [0.108, 0.82], [0.082, 0.91], [0.058, 0.98], [0.045, 1.05], [0.038, 1.10], [0, 1.12]]
  .map(([r, y]) => [r, y > 0.82 ? 0.82 + (y - 0.82) * 0.85 : y]);
function torso(x, y, z) { const q = Math.hypot(x, z / 0.88), y0 = PROF[0][1], y1 = PROF[PROF.length - 1][1];
  if (y <= y0) return Math.hypot(q, y0 - y); if (y >= y1) return Math.hypot(q, y - y1);
  let i = 0; while (PROF[i + 1][1] < y) i++; const t = (y - PROF[i][1]) / (PROF[i + 1][1] - PROF[i][1]);
  // Catmull-Rom radius (smooth gradient -> no cel-shade banding at profile knots)
  const r = j => PROF[Math.max(0, Math.min(PROF.length - 1, j))][0], p0 = r(i - 1), p1 = r(i), p2 = r(i + 1), p3 = r(i + 2), t2 = t * t, t3 = t2 * t;
  const R = Math.max(0, 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)); return (q - R) * 0.9; }

// rabbit-face variants (Nelson: "more alien than rabbit"): '' = v21 current, A subtle, B medium, C stronger
export const FACE = { '': 0, '0': 0, A: 0.4, B: 0.7, C: 1.0 };
const faceParam = () => { try { return new URLSearchParams(location.search).get('face') || 'C'; } catch (e) { return 'C'; } }; // default C; ?face=0 = pre-rabbit v21 face
// one hidden triangle with the attributes the skinned mesh and its morph fix expect (two groups, two morph targets); eye spot for the hidden lids
function standInGeo() {
  const g = new THREE.BufferGeometry(), z3 = () => new THREE.Float32BufferAttribute(new Float32Array(9), 3);
  g.setAttribute('position', z3()); g.setAttribute('normal', z3()); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(12), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4));
  g.setAttribute('aEar', new THREE.Float32BufferAttribute(new Float32Array(3), 1)); g.addGroup(0, 3, 0); g.addGroup(0, 0, 2); g.morphAttributes.position = [z3(), z3()]; g.morphTargetsRelative = true;
  return { geo: g, eyeX: 0.06, eyeY: 1.2, eyeZ: 0.13, eyeS: 0.0165 };
}
export function buildScoutMesh(opts = {}) {
  const fk = FACE[opts.face != null ? opts.face : faceParam()] || 0, hero = opts.hero !== false && fk > 0, low = (opts.quality || qParam()) === 'low', bare = opts.kit === false;
  const cell = opts.cell || (low ? 0.028 : hero ? 0.0205 : 0.022);
  const sculpt = opts.sculpt != null ? !!opts.sculpt : (fk > 0 && sculptParam() === '1');
  const bones = {}, list = [];
  for (const [n, p, o] of BONES) { const b = new THREE.Bone(); b.name = n; b.position.set(...o); bones[n] = b; list.push(b); if (p) bones[p].add(b); }
  // sculpt/bind in an A-pose (arms out, legs slightly apart) so limbs never fuse with the body; anims set identity = arms down, as before
  const SCULPT = sculpt ? { upperArmL: [0, 0, 0.42], upperArmR: [0, 0, -0.42], thighL: [0, 0, 0.27], thighR: [0, 0, -0.27] } // the Blender sculpt's A-pose
    : { upperArmL: [0, 0, 0.785], upperArmR: [0, 0, -0.785], thighL: [0, 0, 0.10], thighR: [0, 0, -0.10] };
  if (sculpt) for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1, E = SCULPT_EAR, L = E.len * (k < 0 ? E.tallR : 1), hy = bones.hips.position.y + bones.spine.position.y + bones.chest.position.y + bones.neck.position.y + bones.head.position.y; // ear pivots at the sculpt's ear roots (official 5H ear tip)
    bones[`ear${s}0`].position.set(E.base[0] * k, E.base[1] - hy, E.base[2]); [0.33, 0.33, 0.31].forEach((f, i) => bones[`ear${s}${i + 1}`].position.set(0, L * f, 0)); }
  // shoulder correction helpers (not in sc.bones, so anim.js never touches them): child of shoulder at the arm socket,
  // driven every frame to HALF the upper-arm rotation (from the sculpt pose) -> deltoid/armpit skin rotates instead of linearly collapsing
  const helpers = {}; for (const s of ['L', 'R']) { const h = new THREE.Bone(); h.name = `shoulderFix${s}`; h.position.copy(bones[`upperArm${s}`].position); bones[`shoulder${s}`].add(h); helpers[s] = h; list.push(h); bones[h.name] = h; }
  for (const n in SCULPT) bones[n].rotation.set(...SCULPT[n]);
  for (const s of ['L', 'R']) helpers[s].rotation.set(...SCULPT[`upperArm${s}`]);
  bones.root.updateMatrixWorld(true);
  const W = n => new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld), idx = n => list.indexOf(bones[n]);
  const chainY = ['hips', 'spine', 'chest', 'neck', 'head'].map(n => [n, W(n).y]);
  const along = y => { for (let i = 0; i < chainY.length - 1; i++) if (y <= chainY[i + 1][1] || i === chainY.length - 2) { const t = Math.max(0, Math.min(1, (y - chainY[i][1]) / (chainY[i + 1][1] - chainY[i][1]))); return [[chainY[i][0], 1 - t], [chainY[i + 1][0], t]]; } };
  // the shared rig draws every rabbit once it has loaded: this one is then hidden (fielders.js, app3d.js) and only its skeleton runs, so it
  // gets a stand-in body instead of the surface-nets mesh (about 60% of the phone's load time: a 3 s task at 4x CPU). The bones are the same
  const standIn = rigReady() && !opts.full;
  const ckey = [fk, cell, hero, low, bare, sculpt, standIn].join('|'); let G = GEO_CACHE.get(ckey); if (!G && standIn) G = standInGeo(); if (!G) { G = (() => { // geometry is identical per variant: build once, share (fielders/umpires/bowlers)
  const hc = W('head').clone().add(new THREE.Vector3(0, 1.1975 - 1.01, 0)); // head centre (old 1.1975 rel. to old head bone 1.01)
  const HR = [0.168, 0.1375 * (1 - 0.12 * fk), 0.138]; hc.y -= 0.1375 * 0.06 * fk; // shorter, less domed cranium (top comes down; chin stays)
  // primitives: [sdf, weightsFn(x,y,z), blendK]
  const P = [];
  const sock = ['L', 'R'].map(s => [s, W(`upperArm${s}`)]);
  P.push([torso, (x, y, z) => { const w = along(y); for (const [s, c] of sock) { const d = Math.hypot(x - c.x, y - c.y, z - c.z), u = Math.max(0, 1 - d / 0.13), k = u * u * (3 - 2 * u) * 0.45; if (k > 0) { w.forEach(e => e[1] *= 1 - k); w.push([`shoulderFix${s}`, k]); } } return w; }, 0]);
  P.push([ellip(new THREE.Vector3(0, 0.42, 0.098), [0.108, 0.159, 0.062]), (x, y) => along(y), 0.04]);
  P.push([ellip(hc, HR), () => [['head', 1]], 0.045]);
  P.push([ellip(new THREE.Vector3(0, 0.30, -0.20 - 0.035 * fk), [0.055 + 0.012 * fk, 0.055 + 0.012 * fk, 0.055 + 0.01 * fk]), () => [['hips', 1]], 0.03]); // tail: bigger, sits proud of the bum
  if (fk > 0 && hero) { // hero sculpt: cheek + muzzle masses with flat PLANES (smooth-intersected), a set jaw; still no nose
    for (const k of [1, -1]) { const c = new THREE.Vector3(0.088 * k, hc.y - 0.056, hc.z + 0.066), e = ellip(c, [0.08, 0.066, 0.068]), n = new THREE.Vector3(0.55 * k, -0.25, 0.8).normalize();
      P.push([(x, y, z) => smax(e(x, y, z), (x - c.x) * n.x + (y - c.y) * n.y + (z - c.z) * n.z - 0.034, 0.022), () => [['head', 1]], 0.05]); }
    { const c = new THREE.Vector3(0, hc.y - 0.063, hc.z + HR[2] - 0.026), e = ellip(c, [0.085, 0.053, 0.06]);
      P.push([(x, y, z) => smax(smax(e(x, y, z), z - (c.z + 0.036), 0.018), (c.y - 0.034) - y, 0.016), () => [['head', 1]], 0.04]); } // muzzle: flat front + flat underside
    P.push([ellip(new THREE.Vector3(0, hc.y - 0.1, hc.z + 0.06), [0.068, 0.028, 0.05]), () => [['head', 1]], 0.035]); } // set of the jaw
  else if (fk > 0) { // rabbit cues: round cheek pads + soft muzzle bulge (no nose), all head-rigid
    for (const k of [1, -1]) P.push([ellip(new THREE.Vector3(0.085 * k, hc.y - 0.055, hc.z + 0.065), [0.072 * fk + 0.01, 0.058 * fk + 0.01, 0.06 * fk + 0.01]), () => [['head', 1]], 0.05]);
    P.push([ellip(new THREE.Vector3(0, hc.y - 0.062, hc.z + HR[2] - 0.028), [0.075 * fk + 0.01, 0.045 * fk + 0.008, 0.05 * fk + 0.01]), () => [['head', 1]], 0.045]); }
  for (const s of ['L', 'R']) {
    const e0 = W(`ear${s}0`); P.push([ellip(new THREE.Vector3(e0.x, e0.y - 0.02, e0.z), [0.046, 0.034, 0.038]), () => [[`ear${s}0`, 0.6], ['head', 0.4]], 0.03]);
    P.push([cone(W(`shoulder${s}`), W(`upperArm${s}`), 0.034, 0.04), () => [[`shoulderFix${s}`, 0.55], [`shoulder${s}`, 0.3], ['chest', 0.15]], 0.014]);
    { const a = W(`upperArm${s}`), b = W(`lowerArm${s}`), ab = b.clone().sub(a), L2 = ab.lengthSq();
      // shoulder stretch correction: the top third of the upper arm shares weight with the shoulder + chest so the deltoid stretches instead of bunching
      P.push([cone(a, b, 0.052, 0.042), (x, y, z) => { const t = Math.max(0, Math.min(1, ((x - a.x) * ab.x + (y - a.y) * ab.y + (z - a.z) * ab.z) / L2)), u = 1 - Math.min(1, t / 0.45), w = u * u * (3 - 2 * u) * 0.55;
        return [[`upperArm${s}`, 1 - w], [`shoulderFix${s}`, w]]; }, 0.014]); }
    P.push([cone(W(`lowerArm${s}`), W(`hand${s}`), 0.043, 0.038), () => [[`lowerArm${s}`, 1]], 0.025]);
    const h = W(`hand${s}`), he = W(`handEnd${s}`); P.push([ellip(h.clone().lerp(he, 0.4), [0.044, 0.046, 0.042]), () => [[`hand${s}`, 1]], 0.02]);
    const th = W(`thigh${s}`); P.push([ellip(new THREE.Vector3(th.x, th.y + 0.02, th.z), [0.071, 0.061, 0.068]), () => [['hips', 0.45], [`thigh${s}`, 0.55]], 0.04]);
    P.push([cone(W(`thigh${s}`), W(`shin${s}`), 0.072, 0.058), () => [[`thigh${s}`, 1]], 0.03]);
    P.push([cone(W(`shin${s}`), W(`foot${s}`), 0.056, 0.048), () => [[`shin${s}`, 1]], 0.025]);
    const f = W(`foot${s}`); P.push([ellip(new THREE.Vector3(f.x, f.y - 0.01, f.z + (hero ? 0.068 : 0.055)), hero ? [0.05, 0.03, 0.124] : [0.048, 0.028, 0.105]), () => [[`foot${s}`, 1]], 0.025]);
  }
  if (sculpt) { const RG = SCULPT_DATA.rings.slice().sort((a, b) => a[0] - b[0]), y0 = RG[0][0], y1 = RG[RG.length - 1][0];
    const ring = y => { let i = 0; while (i < RG.length - 2 && RG[i + 1][0] < y) i++; const A = RG[i], B = RG[i + 1], t = Math.max(0, Math.min(1, (y - A[0]) / (B[0] - A[0] || 1))); return A.map((v, j) => v + (B[j] - v) * t); };
    const sTorso = (x, y, z) => { const r = ring(Math.max(y0, Math.min(y1, y))), w = Math.max(r[2], 1e-3), dd = Math.max(r[3], 1e-3), q = Math.hypot((x - r[1]) / w, (z - r[4]) / dd); return Math.max((q - 1) * Math.min(w, dd), y0 - y, y - y1); };
    P[0] = [sTorso, P[0][1], 0]; P.push([ellip(new THREE.Vector3(0, 1.14, 0.018), [0.18, 0.19, 0.17]), () => [['head', 1]], 0.03]); } // sculpt body/head volumes win their own skin
  const sdf = (x, y, z) => { let d = P[0][0](x, y, z); for (let i = 1; i < P.length; i++) d = smin(d, P[i][0](x, y, z), P[i][2]); return d; };
  // eyes: almond, a bit larger / wider / lower with the variant, pressed onto the real face surface (raymarch along -z)
  const eyeS = 0.0165 * (1 + 0.28 * fk), eyeX = 0.05 + 0.014 * fk, eyeY = hc.y - 0.004 - 0.016 * fk; let eyeZ = 0.3; while (eyeZ > 0 && sdf(eyeX, eyeY, eyeZ) > 0) eyeZ -= 0.0005;
  if (fk > 0) for (const k of [1, -1]) P.push([ellip(new THREE.Vector3(eyeX * k, eyeY + eyeS * 0.62, eyeZ - 0.004), [eyeS * 1.55, eyeS * 0.42, eyeS * 0.55]), () => [['head', 1]], 0.012 + 0.004 * fk]); // soft orange upper-lid fold
  if (hero) for (const k of [1, -1]) { const c = new THREE.Vector3(eyeX * k - 0.004 * k, eyeY + eyeS * 1.45, eyeZ - 0.007), e = ellipR(c, [eyeS * 2.0, eyeS * 0.5, eyeS * 0.85], -0.2 * k); P.push([e, () => [['head', 1]], 0.014]); } // brow ridge, inner end lower = focused
  const body = sculpt ? sculptGeo(low ? 'lod1' : 'hi') : surfaceNets(sdf, [-0.46, -0.07, -0.30], [0.46, 1.36, 0.26], cell);
  const earCh = {}; for (const s of ['L', 'R']) earCh[s] = [0, 1, 2, 3].map(i => [`ear${s}${i}`, W(`ear${s}${i}`).y]);
  const earW = (s, y) => { const ch = earCh[s]; for (let i = 0; i < 3; i++) if (y <= ch[i + 1][1] || i === 2) { const t = Math.max(0, Math.min(1, (y - ch[i][1]) / (ch[i + 1][1] - ch[i][1]))); return [[ch[i][0], 1 - t], [ch[i + 1][0], t]]; } };
  let eyeZs = eyeZ; if (sculpt) { const ps = body.attributes.position; eyeZs = -1; for (let i = 0; i < ps.count; i++) if (Math.hypot(ps.getX(i) - SCULPT_DATA.eyes.x, ps.getY(i) - SCULPT_DATA.eyes.y) < 0.012) eyeZs = Math.max(eyeZs, ps.getZ(i)); }
  // smooth skin weights: soft-min over primitive distances, each primitive contributing its own bone weights
  const pos = body.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const aeB = body.attributes.aEar;
  for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (aeB && aeB.getX(i) > 0) { earW(x > 0 ? 'L' : 'R', y).forEach(([b, w], j) => { si[i * 4 + j] = idx(b); sw[i * 4 + j] = w; }); continue; } // sculpt ear shell: rides the ear spring chain
    const ds = P.map(p => p[0](x, y, z)), dm = Math.min(...ds); const acc = {};
    ds.forEach((d, j) => { const w = Math.exp(-(d - dm) / 0.016); if (w < 0.02) return; for (const [b, bw] of P[j][1](x, y, z)) acc[b] = (acc[b] || 0) + w * bw; });
    const top = Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 4), tot = top.reduce((a, b) => a + b[1], 0);
    top.forEach(([b, w], j) => { si[i * 4 + j] = idx(b); sw[i * 4 + j] = w / tot; }); }
  body.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); body.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  // ears: original leaf shapes (thin, need more resolution than the SDF grid), same draw call as the body
  const parts = [body], eyes = []; if (!body.attributes.aEar) body.setAttribute('aEar', new THREE.Float32BufferAttribute(new Float32Array(body.attributes.position.count), 1));
  const zeroEar = g => { g.setAttribute('aEar', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; };
  const skinRigid = (g, fn) => { g.deleteAttribute('uv'); const c = g.attributes.position.count, a = new Uint16Array(c * 4), w = new Float32Array(c * 4), v = new THREE.Vector3();
    for (let i = 0; i < c; i++) { v.fromBufferAttribute(g.attributes.position, i); fn(v).forEach(([b, x], j) => { a[i * 4 + j] = idx(b); w[i * 4 + j] = x; }); }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4)); return g; };
  if (!sculpt) for (const s of ['L', 'R']) { const base = W(`ear${s}0`), ch = [0, 1, 2, 3].map(i => [`ear${s}${i}`, W(`ear${s}${i}`).y]), len = ch[3][1] - base.y, k = s === 'L' ? 1 : -1;
    const tall = s === 'R', wMax = (tall ? 0.049 : 0.060) * (1 - 0.06 * fk), L2 = len * (tall ? 1.08 : 0.97) * (1 + 0.16 * fk), peak = tall ? 0.42 : 0.55, leaf = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; const w = t < peak ? Math.pow(Math.sin(Math.PI / 2 * t / peak), 0.8) : Math.pow(Math.cos(Math.PI / 2 * (t - peak) / (1 - peak)), 0.65); leaf.push(new THREE.Vector2(0.011 + wMax * w, t * L2)); } leaf[12].x = 0.003;
    const ear = new THREE.LatheGeometry(leaf, 12); ear.scale(1, 1, 0.34); { const ep = ear.attributes.position, ae = new Float32Array(ep.count); for (let i = 0; i < ep.count; i++) ae[i] = ep.getZ(i) > 0.002 && Math.abs(ep.getX(i)) < wMax * 0.8 && ep.getY(i) > 0.02 ? 2 : 1; ear.setAttribute('aEar', new THREE.Float32BufferAttribute(ae, 1)); } // 1 = ear, 2 = inner ear
    { const ep = ear.attributes.position; for (let i = 0; i < ep.count; i++) { const x = ep.getX(i), y = ep.getY(i), z = ep.getZ(i), t = y / L2; let zz = z - 0.9 * x * x / wMax, xx = x; if (!tall && t > 0.62) { const u = (t - 0.62) / 0.38; xx += k * 0.045 * (1 - 0.5 * fk) * u * u; zz += 0.022 * u * u; } ep.setXYZ(i, xx, y, zz); } }
    ear.rotateZ(-k * 0.10 * fk * (tall ? 0.6 : 1)); /* slight outward tilt, still upright */ ear.translate(base.x, base.y - 0.01, base.z); ear.computeVertexNormals();
    parts.push(skinRigid(ear, v => { for (let i = 0; i < 3; i++) if (v.y <= ch[i + 1][1] || i === 2) { const t = Math.max(0, Math.min(1, (v.y - ch[i][1]) / (ch[i + 1][1] - ch[i][1]))); return [[ch[i][0], 1 - t], [ch[i + 1][0], t]]; } })); }
  // eyes: small almond disks pressed onto the face (dark only — no catchlights / no white)
  const eX = sculpt ? SCULPT_DATA.eyes.x : eyeX, eY = sculpt ? SCULPT_DATA.eyes.y : eyeY, eZ = sculpt ? eyeZs + 0.003 : eyeZ, eS = sculpt ? 0.021 : eyeS;
  for (const k of [1, -1]) { const e = new THREE.SphereGeometry(eS, 12, 8); e.scale(1.5, 0.66, 0.42); e.rotateY((0.34 + 0.16 * fk) * k); e.rotateZ(0.22 * k); e.translate(eX * k, eY, eZ - 0.001); e.computeVertexNormals(); eyes.push(zeroEar(skinRigid(e, () => [['head', 1]]))); }
  if (hero && bare && !low) for (const s of ['L', 'R']) { const h = W(`hand${s}`), he = W(`handEnd${s}`), d = he.clone().sub(h).normalize(), side = new THREE.Vector3(0, 0, 1); // four defined fingers (bare paws: fielders/umpires)
    for (let i = 0; i < 4; i++) { const g = new THREE.CapsuleGeometry(0.0115, 0.03, 2, 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); const c = h.clone().addScaledVector(d, 0.062).addScaledVector(side, (i - 1.5) * 0.02); g.translate(c.x, c.y, c.z); g.computeVertexNormals(); parts.push(zeroEar(skinRigid(g, () => [[`hand${s}`, 1]]))); } }
  const strip = g => { for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight', 'aEar', ...(sculpt ? ['uv'] : [])].includes(a)) g.deleteAttribute(a);
    if (sculpt && !g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g.index ? g : g; }; // unmapped parts sample the empty (flat) corner
  const geo = mergeGeometries([mergeGeometries(parts.map(strip)), mergeGeometries(eyes.map(strip))], true);
  shadeAO(geo, W, hc, HR, fk, hero, sculpt);
  // armpit fill: pose-space morph (one per side) sliding side-chest skin out toward the arm; driven by how far the arm hangs down
  { const ps = geo.attributes.position, bodyN = geo.groups[0].count ? geo.groups[0] : null, M = { L: new Float32Array(ps.count * 3), R: new Float32Array(ps.count * 3) };
    for (const [s, c] of sock) { const k = s === 'L' ? 1 : -1, a = M[s];
      for (let i = 0; i < ps.count; i++) { const x = ps.getX(i) * k, y = ps.getY(i), z = ps.getZ(i); if (x < 0.04 || x > c.x * k + 0.01 || Math.abs(z) > 0.09) continue;
        const dy = c.y - y; if (dy < 0.0 || dy > 0.22) continue; const fy = Math.sin(Math.PI * dy / 0.22), fz = 1 - Math.abs(z) / 0.09; a[i * 3] = k * 0.022 * fy * fz * fz; } }
    geo.morphAttributes.position = [new THREE.Float32BufferAttribute(M.L, 3), new THREE.Float32BufferAttribute(M.R, 3)]; geo.morphTargetsRelative = true; }
  geo.groups[1].materialIndex = 2; // furMats() order: fur, accent, eyes, catchlights
  return { geo, eyeX: eX, eyeY: eY, eyeZ: eZ, eyeS: eS }; })(); GEO_CACHE.set(ckey, G); } const { geo, eyeX, eyeY, eyeZ, eyeS } = G;
  const mats = hero || sculpt ? heroMats(low, sculpt) : furMats('orange'), eyeMat = mats[2];
  const mesh = new THREE.SkinnedMesh(geo, mats); mesh.add(bones.root); const skel = new THREE.Skeleton(list); mesh.bind(skel); mesh.frustumCulled = false;
  const outline = new THREE.SkinnedMesh(geo, toonOutline(hero ? 0xc0480f : OUTLINE_LIGHT, hero ? 0.0032 : 0.0036, true)); outline.bind(skel, mesh.bindMatrix); outline.frustumCulled = false; outline.name = 'scoutOutline';
  for (const b of list) b.quaternion.identity(); bones.root.updateMatrixWorld(true);
  const qA = { L: new THREE.Quaternion().setFromEuler(new THREE.Euler(...SCULPT.upperArmL)), R: new THREE.Quaternion().setFromEuler(new THREE.Euler(...SCULPT.upperArmR)) };
  const _dn = new THREE.Vector3(); mesh.updateMorphTargets(); outline.updateMorphTargets(); let fixFrame = -1; const fix = (r) => { const f = r.info.render.frame; if (f === fixFrame) return; fixFrame = f;
    ['L', 'R'].forEach((s, j) => { const q = bones[`upperArm${s}`].quaternion; helpers[s].quaternion.copy(qA[s]).slerp(q, 0.5); helpers[s].updateMatrixWorld(true);
      const down = -_dn.set(0, -1, 0).applyQuaternion(q).y, ang = Math.acos(Math.max(-1, Math.min(1, down))); mesh.morphTargetInfluences[j] = outline.morphTargetInfluences[j] = Math.max(0, Math.min(1, 1 - ang / 0.785)); }); skel.update(); };
  mesh.onBeforeRender = fix; outline.onBeforeRender = fix; // after renderer's own skeleton.update(); ~2 slerps + 1 bone-texture upload per frame
  const group = new THREE.Group(); group.add(mesh, outline); group.userData.scoutMesh = true;
  const lids = opts.lids !== false && !opts.creamAccents ? addLids(bones, mats[0], new THREE.Vector3(eyeX, eyeY, eyeZ), eyeS / 0.0165, 0.34 + 0.16 * fk) : null;
  const bat = buildBat(); group.add(bat);
  const kit = opts.kit !== false ? (hero ? addHeroKit(bones, { low, batId: opts.batId }) : addBattingKit(bones, toonGradient(), opts).map(mergeByMaterial)) : [];
  const ears = { L: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })), R: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })) };
  bones.root.scale.setScalar(BODY_S); bones.root.updateMatrixWorld(true); let first = true;
  return { group, mesh, bones, bat, kit, ears, lids, source: 'mesh', hero, low, sculpt, expr: null, exprCur: { up: EXPR.open.up, lo: EXPR.open.lo, tilt: 0 }, prevHead: new THREE.Vector3(), prevVel: new THREE.Vector3(), get first() { return first; }, set first(v) { first = v; } };
}

// ---------- surface nets (dual contouring-lite), then Laplacian smooth + project back onto the SDF ----------
function surfaceNets(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, N = nx * ny * nz;
  const F = new Float32Array(N), I = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[I(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const cell = new Int32Array(N).fill(-1), P = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], co = [...Array(8)].map((_, c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = co.map(([a, b, c]) => F[I(i + a, j + b, k + c)]); let m = 0; for (const x of v) if (x < 0) m++; if (m === 0 || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, c = 0; for (const [a, b] of E) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += co[a][0] + (co[b][0] - co[a][0]) * t; sy += co[a][1] + (co[b][1] - co[a][1]) * t; sz += co[a][2] + (co[b][2] - co[a][2]) * t; c++; }
    cell[I(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h); }
  const T = [];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = F[I(i, j, k)] < 0;
    const q = (c0, c1, c2, c3, flip) => { if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return; if (flip) T.push(c0, c2, c1, c0, c3, c2); else T.push(c0, c1, c2, c0, c2, c3); };
    if (a !== (F[I(i + 1, j, k)] < 0)) q(cell[I(i, j - 1, k - 1)], cell[I(i, j, k - 1)], cell[I(i, j, k)], cell[I(i, j - 1, k)], !a);
    if (a !== (F[I(i, j + 1, k)] < 0)) q(cell[I(i - 1, j, k - 1)], cell[I(i - 1, j, k)], cell[I(i, j, k)], cell[I(i, j, k - 1)], !a);
    if (a !== (F[I(i, j, k + 1)] < 0)) q(cell[I(i - 1, j - 1, k)], cell[I(i, j - 1, k)], cell[I(i, j, k)], cell[I(i - 1, j, k)], !a); }
  // smooth + project
  const nv = P.length / 3, nb = [...Array(nv)].map(() => new Set()); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { nb[T[t + e]].add(T[t + (e + 1) % 3]); nb[T[t + e]].add(T[t + (e + 2) % 3]); }
  const grad = (x, y, z, e = 0.002) => [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)].map(g => g / (2 * e));
  for (let it = 0; it < 3; it++) { const Q = P.slice();
    for (let v = 0; v < nv; v++) { let sx = 0, sy = 0, sz = 0; for (const u of nb[v]) { sx += P[u * 3]; sy += P[u * 3 + 1]; sz += P[u * 3 + 2]; } const c = nb[v].size || 1; Q[v * 3] = P[v * 3] * 0.4 + sx / c * 0.6; Q[v * 3 + 1] = P[v * 3 + 1] * 0.4 + sy / c * 0.6; Q[v * 3 + 2] = P[v * 3 + 2] * 0.4 + sz / c * 0.6; }
    for (let v = 0; v < nv; v++) { const x = Q[v * 3], y = Q[v * 3 + 1], z = Q[v * 3 + 2], d = f(x, y, z), g = grad(x, y, z), g2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2] || 1; const s = it === 2 ? 1 : 0.6;
      P[v * 3] = x - s * d * g[0] / g2; P[v * 3 + 1] = y - s * d * g[1] / g2; P[v * 3 + 2] = z - s * d * g[2] / g2; } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(T); geo.computeVertexNormals();
  // orientation check: normals must point along +grad
  let agree = 0; const nr = geo.attributes.normal; for (let v = 0; v < nv; v += 17) { const g = grad(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); agree += Math.sign(g[0] * nr.getX(v) + g[1] * nr.getY(v) + g[2] * nr.getZ(v)); }
  if (agree < 0) { const ix = geo.index.array; for (let t = 0; t < ix.length; t += 3) { const s = ix[t]; ix[t] = ix[t + 1]; ix[t + 1] = s; } geo.computeVertexNormals(); }
  // final normals from the analytic gradient (cel shading wants clean bands, not facet noise)
  for (let v = 0; v < nv; v++) { const g = grad(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]), l = Math.hypot(...g) || 1; nr.setXYZ(v, g[0] / l, g[1] / l, g[2] / l); }
  return geo; }

// vertex-colour AO + depth gradient (same recipe as scout.js §12.2) and a single clean sphere-shaded head
function shadeAO(geo, W, hc, HR, fk = 0, hero = false, sculpt = false) { const ae = geo.attributes.aEar, DEEP = [0.93, 0.74, 0.66];
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count, col = new Float32Array(n * 3), v = new THREE.Vector3(), occ = [0.66, 0.56, 0.5];
  const earB = ['L', 'R'].map(s => W(`ear${s}0`)), shB = ['L', 'R'].map(s => W(`shoulder${s}`));
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i);
    const ex = v.x / HR[0], ey = (v.y - hc.y) / HR[1], ez = (v.z - hc.z) / HR[2], e = Math.hypot(ex, ey, ez);
    if (!sculpt && Math.abs(e - 1) < 0.08 && v.y > hc.y - 0.07 + 0.09 * fk) { const a = Math.min(1, (v.y - (hc.y - 0.07 + 0.09 * fk)) / 0.10), nx = ex / HR[0], ny = ey / HR[1], nz = ez / HR[2], l = Math.hypot(nx, ny, nz) || 1;
      const ox = nor.getX(i), oy = nor.getY(i), oz = nor.getZ(i), mx = ox + (nx / l - ox) * a, my = oy + (ny / l - oy) * a, mz = oz + (nz / l - oz) * a, ml = Math.hypot(mx, my, mz) || 1; nor.setXYZ(i, mx / ml, my / ml, mz / ml); }
    const bump = (d, r) => Math.max(0, 1 - d / r); let f = 0;
    f = Math.max(f, 0.0 * bump(Math.abs(v.y - (hc.y - 0.135)), 0.045) * (Math.hypot(v.x, v.z) < 0.13 ? 1 : 0));
    for (const b of earB) f = Math.max(f, 0.55 * bump(v.distanceTo(b), 0.06));
    for (const b of shB) f = Math.max(f, 0.22 * bump(Math.hypot(v.x - b.x, v.y - b.y + 0.07, v.z - b.z), 0.12));
    f = Math.max(f, 0.7 * bump(v.y + 0.03, 0.06));
    const g = 0.86 + 0.14 * Math.min(1, Math.max(0, v.y)); let t = 0; if (hero) { // tonal depth: deeper orange (never brown/grey) inside the ears, under the chin/jaw, in creases
      if (ae && ae.getX(i) > 1.5) t = Math.max(t, 0.85); const ny = nor.getY(i); if (v.y < hc.y - 0.04 && v.y > hc.y - 0.2 && Math.hypot(v.x, v.z - hc.z) < 0.16) t = Math.max(t, Math.max(0, -ny) * 0.9); t = Math.max(t, f * 0.6); }
    for (let c = 0; c < 3; c++) col[i * 3 + c] = g * (1 + (occ[c] - 1) * f * (hero ? 0.5 : 1)) * (1 + (DEEP[c] - 1) * t); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); nor.needsUpdate = true; }

// eyelids in body colour (expressions/blink from scout.js updateLids), sized to the smaller almond eyes
function addLids(bones, furMat, eye, sc = 1, eyeRY = 0.34) {
  const head = bones.head; head.updateWorldMatrix(true, false); const hw = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld), lids = {};
  const mk = top => { const g = new THREE.SphereGeometry(0.018 * sc, 12, 6, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2); g.scale(1.5, 0.72, 0.58); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
  const gu = mk(true), gl = mk(false);
  for (const k of [1, -1]) { const s = k > 0 ? 'L' : 'R';
    for (const [nm, g] of [['up', gu], ['lo', gl]]) { const piv = new THREE.Object3D(); piv.position.set(eye.x * k - hw.x, eye.y - hw.y, eye.z - 0.004 - hw.z); piv.rotation.y = eyeRY * k; const m = new THREE.Mesh(g, furMat); m.frustumCulled = false; piv.add(m); head.add(piv); lids[nm + s] = piv; } }
  return lids; }

// collapse a kit group (pad / glove) into one mesh per material: same look, ~55% fewer draw calls
function mergeByMaterial(grp) {
  grp.updateMatrix(); const by = new Map(); grp.children.slice().forEach(m => { if (!m.isMesh) return; m.updateMatrix(); const g = m.geometry.clone().applyMatrix4(m.matrix); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    const key = m.material.uuid; if (!by.has(key)) by.set(key, { mat: m.material, geos: [], name: '' }); const e = by.get(key); e.geos.push(g.index ? g.toNonIndexed() : g); if (m.name) e.name = m.name; grp.remove(m); });
  for (const { mat, geos, name } of by.values()) { const mm = new THREE.Mesh(mergeGeometries(geos), mat); if (name) mm.name = name; grp.add(mm); }
  return grp; }

// ---------- hero materials ----------
const HERO = {};
// fur look shared by the hero and every recoloured cast member: short-fur sheen, rim, warm light through the ears, fine fur-direction
// normal noise; with the sculpt also the baked normal / AO / curvature maps (curvature lifts fur tips on convex forms, settles cavities)
function furDecor(fur, low, sculpt, earGlow = 0xff7a30, sheen = 0xffb68a) { const base = fur.onBeforeCompile;
  fur.userData.toon.uSheen = { value: new THREE.Color(sheen) }; fur.userData.toon.uEarGlow = { value: new THREE.Color(earGlow) };
  const M = sculpt ? sculptMaps() : null; if (M) { fur.normalMap = M.normal; fur.normalScale = new THREE.Vector2(0.45, 0.45); fur.aoMap = M.ao; fur.aoMapIntensity = 0.85; fur.userData.toon.uCurv = { value: M.curv }; }
  fur.onBeforeCompile = sh => { base(sh); Object.assign(sh.uniforms, { uSheen: fur.userData.toon.uSheen, uEarGlow: fur.userData.toon.uEarGlow }); if (M) sh.uniforms.uCurv = fur.userData.toon.uCurv;
    sh.vertexShader = 'attribute float aEar;\nvarying vec3 vFurP;\nvarying float vEar;\nvarying vec2 vSUv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFurP = position; vEar = aEar; vSUv = uv;');
    let fs = sh.fragmentShader.replace('reflectedLight.directDiffuse += ramp * directLight.color * BRDF_Lambert( material.diffuseColor ) * 1.15;', `reflectedLight.directDiffuse += ramp * directLight.color * BRDF_Lambert( material.diffuseColor ) * 1.15;
  { float fv = 1.0 - clamp( dot( geometryNormal, geometryViewDir ), 0.0, 1.0 ); reflectedLight.directDiffuse += uSheen * directLight.color * pow( fv, 3.0 ) * smoothstep( 0.0, 0.45, nl ) * 0.1;
    float ear = clamp( vEar, 0.0, 1.0 ), back = clamp( dot( -directLight.direction, geometryViewDir ), 0.0, 1.0 ); reflectedLight.directDiffuse += uEarGlow * directLight.color * ear * ( pow( back, 3.0 ) * 0.3 + smoothstep( -0.6, 0.1, -nl ) * 0.06 ); }`);
    if (M) fs = fs.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * ( 1.0 - step( 0.5, vEar ) );')) // thin ear shells bake badly: flat there
      .replace('#include <color_fragment>', '#include <color_fragment>\n  { float cv = texture2D( uCurv, vSUv ).r; diffuseColor.rgb *= mix( 0.86, 1.1, smoothstep( 0.25, 0.75, cv ) ) * ( vEar > 0.5 ? 1.0 : 1.0 ); }');
    if (!low) fs = fs.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 q = vFurP * vec3( 520.0, 110.0, 520.0 ); float a = sin( q.x + 2.1 * sin( q.y * 0.9 ) ) * sin( q.z * 1.13 + q.y * 0.37 ), b = sin( q.z + 1.7 * sin( q.y * 0.7 + 1.3 ) ) * sin( q.x * 0.91 - q.y * 0.29 ); normal = normalize( normal + 0.035 * vec3( a, -0.35 * abs( a + b ), b ) ); }`);
    if (M && !low) fs = fs.replace('vec3 q = vFurP', 'vec3 q = vFurP'); // (fur noise kept on top of the baked map)
    sh.fragmentShader = 'varying vec3 vFurP;\nvarying float vEar;\nvarying vec2 vSUv;\nuniform vec3 uSheen; uniform vec3 uEarGlow;\n' + (M ? 'uniform sampler2D uCurv;\n' : '') + fs; };
  fur.customProgramCacheKey = () => 'heroFur' + (low ? 'L' : 'H') + (sculpt ? 'S' : ''); return fur; }
function heroMats(low, sculpt = false) { const k = (low ? 'low' : 'hi') + (sculpt ? 'S' : ''); if (HERO[k]) return HERO[k];
  const fur = furDecor(charToon(TOK.furLit, { shade: TOK.furShade, rim: 0xffa070, rimK: 0.38, vc: true, sss: 0x4a1000, unique: true }), low, sculpt);
  const eye = new THREE.MeshPhongMaterial({ color: 0x24140c, specular: 0x9a6446, shininess: 140 }); // wet look: warm brown glint, never white
  return HERO[k] = [fur, fur, eye, eye]; }
// recoloured cast on the same sculpt (white fielders, oat umpires, orange 2nd batter): same maps, different fur
const CAST = {};
export function sculptFurMats(kind = 'white', lit, shade) { const k = kind + (lit || '') + (shade || ''); if (CAST[k]) return CAST[k];
  if (kind === 'orange' && !lit) return CAST[k] = heroMats(false, true);
  const P = kind === 'orange' ? [TOK.furLit, TOK.furShade, 0xffa070, 0.38, 0x4a1000, 0xff7a30] : kind === 'oat' ? [TOK.oat, TOK.oatShade, 0xf1e8dd, 0.35, 0x140c08, 0xe8b890] : [TOK.white, TOK.whiteShade, TOK.whiteRim, 0.3, 0x140c08, 0xf0b0a0];
  const fur = furDecor(charToon(lit || P[0], { shade: shade || P[1], rim: P[2], rimK: P[3], vc: true, sss: P[4], unique: true }), false, true, P[5], 0xffffff);
  const eye = new THREE.MeshPhongMaterial({ color: 0x24140c, specular: 0x6a4a36, shininess: 120 }); return CAST[k] = [fur, fur, eye, eye]; }
