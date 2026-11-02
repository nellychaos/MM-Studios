// The shared Scout rig (art/scout/, the same model, clips and runtime as Scout Smash), for every Sixes character.
// The look is the Smash one: two-band toon (shade 0.62), a rim on the shade side, an inverted-hull outline with the crease mask.
// This renderer is Z-up (app3d.js t3: sim (x, y, z) -> three (x, -y, z)); the glTF rig is Y-up, so each rabbit sits in a holder
// turned +90 degrees about X. A heading here is the old fielders.js convention: the direction the rabbit faces, as an angle in the
// world XY plane (0 = world +X).
import { HK } from './hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../../core/vendor/meshopt_decoder.module.js'; // the packed clip file (tools/clips_pack.mjs)
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ScoutRuntime } from '../assets/scout/runtime/scout_rig.js';

export const SCOUT_SCALE = 1.45; // the family scale (Smash): the model's short limbs meet human contact heights, the warp does the rest
const OUTLINE = 0x3a1a0a, SHADE = 0.62, RIM = 0xffd2b0;
// furs: Scout is orange (the texture); the cast is the same model recoloured (SIXES-SPEC section 4)
// the Grok build's cast colours (src/toon.js TOK, cast.js): the fielding side are white rabbits, the umpires oat-grey (never confusable with
// white fielders or orange batters), and the non-striker is an orange rabbit of Scout's family, so he keeps Scout's own fur
export const FUR = { fielder: ['#f7f4ef', '#f2dcd6'], keeper: ['#f7f4ef', '#f2dcd6'], bowler: ['#f7f4ef', '#f2dcd6'], umpire: ['#bfb3a7', '#f1e8dd'] };
const RIG = { ready: false, meta: null, full: null, light: null, lightest: null, touch: false };
export const rigReady = () => RIG.ready;
export const rigMeta = () => RIG.meta;
export const rigTouch = () => RIG.touch; // a phone: the cast uses the lightest mesh (the draw-call budget, STYLE.md section 9)

const gradient = (() => { const t = new THREE.DataTexture(new Uint8Array([Math.round(SHADE * 255), 255]), 2, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
function toonFrom(map, crease) {
  if (map) { map.magFilter = map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; }
  const m = new THREE.MeshToonMaterial({ map, gradientMap: gradient });
  m.onBeforeCompile = sh => {
    sh.uniforms.uRim = { value: new THREE.Color(RIM) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCrease;' + (crease ? '\nattribute float _outline;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrease = ' + (crease ? '_outline;' : '1.0;'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nvarying float vCrease;')
      .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition); float facing = abs(dot(normal, vd)); outgoingLight = mix(outgoingLight, uRim, step(facing, 0.3) * 0.35 * vCrease); }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (crease ? 'scout-toon-crease' : 'scout-toon');
  return m;
}
const hullFor = crease => { const m = new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + (crease ? '\nattribute float _outline;' : ''))
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.009' + (crease ? ' * _outline;' : ';')); };
  m.customProgramCacheKey = () => (crease ? 'scout-hull-crease' : 'scout-hull'); return m; };
const hull = [hullFor(false), hullFor(true)];
// the cast items (src/cast3d.js) take the rig's own toon and outline, so a hat or band matches the body
export const castMaterials = () => ({ toon: map => toonFrom(map, false), hull: hull[0] });
// a signature item on a rig (src/cast3d.js): built on its Scout_Body, the rig's own toon; phones get the low LOD and no outline (1 call)
let buildItem = null; export const setCastBuilder = fn => { buildItem = fn; };
export function castItemOn(R, spec, THREE_, slot = 'main') { // one item per slot (Scout wears a head item and wristbands)
  const items = R.castItems || (R.castItems = {}); if (items[slot]) { items[slot].userData.dispose(); items[slot] = null; } if (slot === 'main') R.castItem = null; if (!buildItem || !spec) return null;
  let body = null; R.root.traverse(o => { if (!body && o.isSkinnedMesh && o.name.startsWith('Scout_Body')) body = o; }); if (!body) return null;
  const M = castMaterials(), phone = RIG.touch, it = buildItem(THREE_ || THREE, spec, body, { toon: M.toon, hull: phone ? null : M.hull, lod: phone ? 'lo' : 'hi' });
  items[slot] = it; if (slot === 'main') R.castItem = it; if (it) body.parent.add(it); return it;
}
const furTex = {}, mats = new Map();
function recolour(tex, fur, inner) {
  const k = fur + inner; if (furTex[k]) return furTex[k];
  const img = tex.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const c2 = cv.getContext('2d'); c2.drawImage(img, 0, 0); const d = c2.getImageData(0, 0, cv.width, cv.height), a = d.data, F = new THREE.Color(fur), I = new THREE.Color(inner);
  for (let i = 0; i < a.length; i += 4) { const r = a[i], g = a[i + 1], b = a[i + 2]; if (r > 180 && g < 170 && b < 120) { const t = g > 110 ? I : F; a[i] = t.r * 255; a[i + 1] = t.g * 255; a[i + 2] = t.b * 255; } }
  c2.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; return (furTex[k] = t);
}

// load once: Scout's full model (LOD1 on phones), LOD1 for the near cast, LOD2 for far fielders, and the clips (one file for all)
export async function loadRig(base = 'assets/scout/') {
  RIG.touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), get = f => f ? L.loadAsync(base + f).catch(() => null) : Promise.resolve(null);
  const [meta, lod0, lod1, lod2, clips] = await Promise.all([fetch(base + 'scout_anims.json').then(r => r.json()), get(RIG.touch ? null : 'scout_lod0.glb'), get('scout_lod1.glb'), get('scout_lod2.glb'), get('scout_clips_cricket.mo.glb').then(g => g || get('scout_clips_cricket.glb')).then(g => g || get('scout_clips.glb'))]); // Sixes needs only the cricket clips, meshopt-packed first
  // Scout's own mesh: LOD0 on a desktop, LOD1 on a phone (the Smash rule; a phone never downloads LOD0 unless LOD1 is missing).
  // scout.glb (the mesh with every clip, 3.8 MB) only if a file is missing
  const main = RIG.touch ? lod1 || await get('scout_lod0.glb') : lod0, full = main && clips ? main : await get('scout.glb');
  if (!full || !meta) throw new Error('Scout model not found at ' + base);
  const anims = (clips || full).animations;
  // each clip's length is its frame count (scout_anims.json): the packed file keeps a clip with no motion (stride_back,
  // stride_front) as one key per track, which made it 1/30 s long (tools/clips_pack.mjs checks the same rule)
  for (const a of anims) { const f = meta.clips && meta.clips[a.name] && meta.clips[a.name].frames; if (f && a.duration < f / (meta.fps || 30) - 1e-3) a.duration = f / (meta.fps || 30); } // only ever longer: the others keep their exact end key
  for (const g of [full, lod1, lod2]) if (g) g.animations = anims; // one version of every clip for the whole cast
  RIG.meta = meta; RIG.full = RIG.touch && lod1 ? lod1 : full; RIG.light = lod1 || full; RIG.lightest = lod2 || lod1 || full; RIG.ready = true;
  return RIG;
}

// one rabbit. kind: 'scout' | 'partner' | 'fielder' | 'keeper' | 'bowler' | 'umpire'. far: the lightest mesh, no outline, no face.
export function makeRabbit(scene, kind, opts = {}) {
  const src = opts.far ? RIG.lightest : kind === 'scout' ? RIG.full : RIG.light, root = SkeletonUtils.clone(src.scene), meshes = [];
  let face = null; root.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.frustumCulled = false;
    if (o.name.startsWith('Scout_Face')) { if (opts.far) { o.visible = false; continue; } const m = o.material; face = o; o.material = new THREE.MeshBasicMaterial({ map: m.map, transparent: m.transparent, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); continue; }
    if (/^prop_/.test(o.name) || o.parent && /^prop_/.test(o.parent.name)) { o.visible = false; continue; } // the kit bat (kit3d.js) replaces prop_bat
    const map0 = o.material.map; let map = map0; const fur = opts.fur || FUR[kind]; if (fur && map) map = recolour(map, fur[0], fur[1]);
    const crease = !!o.geometry.attributes._outline, key = (map ? map.uuid : '-') + crease;
    if (map0) (meshes.fur || (meshes.fur = [])).push({ o, map0, crease });
    if (!mats.has(key)) mats.set(key, toonFrom(map, crease)); o.material = mats.get(key);
    if (!opts.far) { const h = o.clone(); h.material = hull[crease ? 1 : 0]; h.frustumCulled = false; o.parent.add(h); }
  }
  // opts.parent: a group that already turns the Y-up model upright and faces it (the old fielders.js group); else a Z-up holder in the scene
  const upright = new THREE.Group(); if (!opts.parent) upright.rotation.x = Math.PI / 2; upright.scale.setScalar(SCOUT_SCALE); upright.add(root);
  const holder = new THREE.Group(); holder.add(upright); (opts.parent || scene).add(holder);
  // the actions are made when a clip is first asked for, not all at once: with 119 clips and about 15 rabbits, making every action at
  // boot was over a second of long tasks before the first ball. R.acts reads as before (R.acts.name, 'name' in R.acts); a loop over it
  // (setClip, the bowler's stride probe) sees only the actions made so far, the only ones that can have a weight
  const mixer = new THREE.AnimationMixer(root), byName = src.clipMap || (src.clipMap = Object.fromEntries(src.animations.map(a => [a.name, a])));
  const acts = new Proxy({}, {
    get(t, n) { if (typeof n === 'string' && !(n in t) && Object.hasOwn(byName, n)) { const act = mixer.clipAction(byName[n]); act.play(); act.setEffectiveWeight(0); act.paused = true; t[n] = act; } return t[n]; },
    has(t, n) { return n in t || (typeof n === 'string' && Object.hasOwn(byName, n)); } });
  const bones = {}; root.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const R = { far: !!opts.far, kind, holder, upright, furMeshes: meshes.fur || [], root, mixer, acts, bones, rt: new ScoutRuntime(THREE, root, RIG.meta, { bodyGuardAlways: kind === 'scout' || kind === 'partner' }), face, /* the batters: never a paw in the belly (art/scout runtime body guard) */ socket: bones.hand_R_prop, w: {}, cur: 'idle', ph: Math.random() * 6, blinkT: 1 + Math.random() * 3 };
  if (opts.build) setRabbitLook(R, { build: opts.build });
  (HK.__rigs = HK.__rigs || []).push(R); // for the clip census probe
  return R;
}
// a cast member's own look (src/looks.js): fur and inner ear ([fur, inner], the palette recoloured, no new draw call) and a build
// ([width, height], factors on the family scale about the feet, in the model's own frame). Either may be left out
export function setRabbitLook(R, look = {}) {
  if (look.fur) for (const f of R.furMeshes) { const map = recolour(f.map0, look.fur[0], look.fur[1]), key = map.uuid + f.crease;
    if (!mats.has(key)) mats.set(key, toonFrom(map, f.crease)); f.o.material = mats.get(key); }
  if (look.build && R.upright) { const [w, h] = look.build; R.upright.scale.set(SCOUT_SCALE * w, SCOUT_SCALE * h, SCOUT_SCALE * w); }
}
export const hasClip = (R, n) => !!R.acts[n];
export const clipLen = (R, n) => (R.acts[n] ? R.acts[n].getClip().duration : 2);
// blend toward one clip; its time is set directly (actions are timed by the sim, not the clock)
export function setClip(R, name, time, fade = 0.3) {
  if (!R.acts[name]) name = 'idle';
  for (const [n, act] of Object.entries(R.acts)) {
    const tgt = n === name ? 1 : 0; let w = (R.w[n] ?? 0) + (tgt - (R.w[n] ?? 0)) * fade; if (w < 1e-3) w = 0; R.w[n] = w;
    act.setEffectiveWeight(w); if (n === name) act.time = Math.max(0, Math.min(time, act.getClip().duration - 1e-3));
  }
  R.cur = name;
}
// place a rabbit at a world (Z-up) position, facing heading (radians in the world XY plane)
export function placeRabbit(R, pos, heading, show = true) {
  R.holder.visible = show; if (!show) return;
  R.holder.position.set(pos.x, pos.y, pos.z || 0); R.holder.rotation.set(0, 0, heading + Math.PI / 2); // the upright model faces world -Y at 0
}
// the run cycle for a ground speed (m/s): a gait clip, or run_bat / walk_bat (the bat carried), played at the rate that matches the speed
// (a clip's speed is in Scout m/s at 1.0x; Scout is drawn at 1.45x). The phase lives on the rabbit as a share of the cycle, so changing
// speed or gait never jumps: every gait clip lands the right foot on frame 1 (scout_anims.json), so the same share is the same step.
// a looping clip's keys run from frame 1 (t = 1/30 s) to its last frame, which repeats frame 1 (scout_anims.json time_note), so its real
// cycle is [1/30, duration]; played from 0 it holds frame 1 for 1/30 s each cycle and the planted foot slides (mechanics, the Smash loopAt)
const LOOP_T0 = () => 1 / ((RIG.meta && RIG.meta.fps) || 30);
// the gait ladders (the Smash render3d.js GAITS): the clips in order of their drawn pace (walk 0.64, walk_brisk 1.45, run 1.33,
// stride 3.04, sprint 4.94 m/s); a gait changes at the geometric mean of two neighbours' paces, with a 10 percent band each side so a
// speed near a switch does not flicker. calm: the walks (the walk-in with the bowler, the walk back to the mark), no jog
const LADDER = { run: ['walk', 'run', 'stride', 'sprint'], calm: ['walk', 'walk_brisk', 'stride', 'sprint'] }, GAIT_BAND = 0.1;
export function runCycle(R, dt, speed, withBat, calm) {
  let name;
  if (withBat) { // the batters: walk below 0.9 m/s (back to walk below 0.9, up to run above 1.1), run_bat above, sprint_bat at top speed
    // (v31 running: sprint_bat drawn at 7.5 m/s; the switch at the geometric mean of run_bat's and sprint_bat's paces, 10 percent band)
    const walkUp = (R.gait || 'walk') === 'walk' ? 1.1 : 0.9, slow = speed < walkUp, clips = RIG.meta.clips, sp = n => clips[n] && clips[n].speed ? clips[n].speed * SCOUT_SCALE : 0;
    const sw = R.acts.sprint_bat && sp('sprint_bat') ? Math.sqrt(sp('run_bat') * sp('sprint_bat')) * (R.gait === 'sprint' ? 1 - GAIT_BAND : 1 + GAIT_BAND) : 1e9;
    R.gait = slow ? 'walk' : speed > sw ? 'sprint' : 'run'; name = slow && R.acts.walk_bat ? 'walk_bat' : R.gait === 'sprint' ? 'sprint_bat' : 'run_bat';
  } else {
    const clips = RIG.meta.clips, pace = n => clips[n].speed * SCOUT_SCALE, L = LADDER[calm ? 'calm' : 'run'].filter(n => R.acts[n] && clips[n] && clips[n].speed);
    if (!L.length) return null;
    const at = L.indexOf(R.gait), near = at >= 0 || !clips[R.gait] ? at : L.reduce((k, n, j) => (Math.abs(pace(n) - pace(R.gait)) < Math.abs(pace(L[k]) - pace(R.gait)) ? j : k), 0); // from the other ladder: the gait nearest his pace (run 1.33 = walk_brisk 1.45)
    // the gait follows the speed up over 0.15 s and down over 0.05 s (a speed that jitters frame to frame, 1.7 to 2.5 m/s, flickered
    // stride > walk_brisk > stride; a slow fall kept a fast gait at half its pace as he pulled up); under walking pace (pulling up) at once.
    // The legs' rate follows the speed itself
    R.gaitV = R.gaitV == null || !(dt > 0) || speed < pace(L[0]) ? speed : R.gaitV + (speed - R.gaitV) * (1 - Math.exp(-dt / (speed > R.gaitV ? 0.15 : 0.05))); const gv = R.gaitV;
    let i = Math.max(0, near);
    while (i < L.length - 1 && gv > Math.sqrt(pace(L[i]) * pace(L[i + 1])) * (1 + GAIT_BAND)) i++;
    while (i > 0 && gv < Math.sqrt(pace(L[i - 1]) * pace(L[i])) * (1 - GAIT_BAND)) i--;
    name = L[i]; R.gait = name;
  }
  if (!R.acts[name]) return null;
  const cs = (RIG.meta.clips[name] && RIG.meta.clips[name].speed) || 1, rate = Math.max(0.25, speed / (cs * SCOUT_SCALE));
  const t0 = LOOP_T0(), loop = clipLen(R, name) - t0; R.runT = ((R.runT || 0) + dt * rate / loop) % 1; return { clip: name, time: t0 + R.runT * loop }; // the cycle is [1/30, duration] (no held first frame)
}
// one frame of animation: the clip at its time, then the runtime layers (contact warp, eyes on the ball, ear and tail springs)
// hands: [{ event, hand: 'R' | 'L' | 'both', target, pre, post }] puts a paw on a world point at a clip event (a catch, the bowler's release)
// the pelvis swing of a gait, damped (Nelson 2026-10-24, the fielders' walk-in: "the rabbits wiggle a lot"; the walks turned the hips
// 24 to 29 deg each step, a person's pelvis about 10): the hips go toward the clip's mean hips pose, keeping `keep` of the swing. The spine
// and the thighs keep their drawn world pose (joint and turn), so the legs, the feet's plants and the upper body are as drawn; the pelvis
// and the tail swing less
const _hipsMean = new Map(), _q0 = new THREE.Quaternion(), _qd = new THREE.Quaternion();
function hipsMean(R, clip) {
  if (_hipsMean.has(clip)) return _hipsMean.get(clip);
  const tr = R.acts[clip] && R.acts[clip].getClip().tracks.find(t => t.name === 'hips.quaternion'); let m = null;
  if (tr) { const v = tr.values, a = new THREE.Vector4(); for (let i = 0; i < v.length; i += 4) { const s = i && v[i] * v[0] + v[i + 1] * v[1] + v[i + 2] * v[2] + v[i + 3] * v[3] < 0 ? -1 : 1; a.x += s * v[i]; a.y += s * v[i + 1]; a.z += s * v[i + 2]; a.w += s * v[i + 3]; }
    m = new THREE.Quaternion(a.x, a.y, a.z, a.w).normalize(); }
  _hipsMean.set(clip, m); return m; }
function dampHips(R, clip, keep) {
  const H = R.bones.hips, m = H && hipsMean(R, clip); if (!m) return;
  _q0.copy(H.quaternion); H.quaternion.slerpQuaternions(m, _q0, keep); _qd.copy(H.quaternion).invert().multiply(_q0); // new hips^-1 x drawn hips
  for (const c of [R.bones.spine, R.bones.thighL, R.bones.thighR]) if (c) { c.position.applyQuaternion(_qd); c.quaternion.premultiply(_qd); } }
// sway: the share of a gait's pelvis swing to keep (dampHips), or none
// layer: { clip, time, weight } an upper-body layer clip (its tracks are the chest and up only: call_yes, call_wait) mixed over the clip;
// three's mixer slerps it in at weight / (1 + weight) on the bones it has
export function animate(R, dt, { clip = 'idle', time = null, fade, contact = null, look = null, warp = false, hands = null, sway = null, layer = null } = {}) {
  const t = time == null ? LOOP_T0() + ((performance.now() / 1000 + R.ph) % (clipLen(R, clip) - LOOP_T0())) : time; // a clock-driven loop: the same [1/30, duration] cycle
  const spun = clip !== R.cur && RIG.meta.clips[R.cur] && RIG.meta.clips[R.cur].root_yaw_deg; // leaving a clip that spins the root (the running turns): a cut, a blend sweeps the hips through the spin
  R.rt.restore(clip); setClip(R, clip, t, fade ?? (clip === R.cur ? 0.35 : spun ? 1 : 0.22));
  if (R.layerOn && (!layer || layer.clip !== R.layerOn) && R.acts[R.layerOn]) { R.acts[R.layerOn].setEffectiveWeight(0); R.layerOn = null; }
  if (layer && R.acts[layer.clip] && layer.clip !== clip) { const a = R.acts[layer.clip]; a.setEffectiveWeight(layer.weight ?? 3); a.time = Math.max(0, Math.min(layer.time, a.getClip().duration - 1e-3)); R.w[layer.clip] = 0; R.layerOn = layer.clip; }
  R.mixer.update(0);
  if (sway != null && sway < 1) dampHips(R, clip, sway);
  if (R.far && !hands && !(warp && contact)) return t; // QA perf: a far character on a phone skips the runtime (ear springs and the look are below a pixel there)
  R.rt.apply(dt, { clip: warp || hands ? clip : null, time: t, contactTarget: contact, handTargets: hands, lookTarget: look, warp: warp && !!contact, look: !!look, springs: true });
  return t;
}
// the face: focus in play, happy after a boundary, sad after a wicket, a blink now and then
export function faceMood(R, dt, mood) {
  if (!R.face || !R.face.morphTargetDictionary) return;
  const d = R.face.morphTargetDictionary, inf = R.face.morphTargetInfluences, set = (k, v) => { if (d[k] != null) inf[d[k]] += (v - inf[d[k]]) * 0.25; };
  set('happy', mood === 'happy' ? 1 : 0); set('mouth_smile', mood === 'happy' ? 1 : 0); set('sad', mood === 'sad' ? 1 : 0); set('mouth_frown', mood === 'sad' ? 0.8 : 0); set('focus', mood === 'focus' ? 0.7 : 0);
  R.blinkT -= dt; if (R.blinkT < -0.12) R.blinkT = 2 + Math.random() * 3; if (d.blink != null) inf[d.blink] = R.blinkT < 0 ? 1 : 0;
}
