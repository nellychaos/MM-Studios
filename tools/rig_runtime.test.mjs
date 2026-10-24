// The shared rig runtime (art/scout/runtime/scout_rig.js) gives the same pose, bit for bit, as the reference runtime.
// It runs the runtime on Scout's real skeleton (the nodes of art/scout/scout_lod1.glb, built as three.js bones) over 600 frames:
// a mixer-like pose each frame, clip changes, the contact warp, hand targets on events, the look-at and the springs, at uneven
// frame times. Every bone's position, quaternion and scale after each apply() go into one hash. The same run on the reference
// runtime (tools/rig_runtime.ref.js, the runtime as it was at ba7c6e2) must give the same hash, so new art (clips, contact
// points) never breaks the check. A speed-up of the runtime must leave the hash alone; an intended change of what it does
// copies the new runtime over tools/rig_runtime.ref.js in the same commit.
//   node tools/rig_runtime.test.mjs
// It also checks that the copies in smash/assets/scout/runtime and sixes/prototype/assets/scout/runtime equal the art copy,
// and prints the time per apply().
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE = await import(pathToFileURL(path.join(ROOT, 'smash/assets/vendor/three-0.170.0/build/three.module.min.js')).href);
const runtimes = { current: (await import(pathToFileURL(path.join(ROOT, 'art/scout/runtime/scout_rig.js')).href)).ScoutRuntime, reference: (await import(pathToFileURL(path.join(ROOT, 'tools/rig_runtime.ref.js')).href)).ScoutRuntime };
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'art/scout/scout_anims.json'), 'utf8'));
let fails = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails++; };

// Scout's skeleton from the glTF node tree (joints as bones), under a holder that turns and moves like the games' holders
function skeleton() {
  const b = fs.readFileSync(path.join(ROOT, 'art/scout/scout_lod1.glb')), j = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)).toString());
  const joints = new Set(j.skins[0].joints), objs = j.nodes.map(n => { const o = joints.has(j.nodes.indexOf(n)) ? new THREE.Bone() : new THREE.Object3D(); o.name = n.name || '';
    if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); return o; });
  j.nodes.forEach((n, i) => (n.children || []).forEach(c => objs[i].add(objs[c])));
  const model = new THREE.Group(); for (const i of j.scenes[0].nodes) model.add(objs[i]);
  const upright = new THREE.Group(); upright.scale.setScalar(1.45); upright.add(model);
  const holder = new THREE.Group(); holder.add(upright); const scene = new THREE.Scene(); scene.add(holder);
  return { model, holder };
}

function run(ScoutRuntime) {
  // a small deterministic random source
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const { model, holder } = skeleton(), rt = new ScoutRuntime(THREE, model, meta), bones = Object.values(rt.bones);
  const rest = bones.map(b => ({ p: b.position.clone(), q: b.quaternion.clone() }));
  const clips = ['forehand', 'backhand', 'serve', 'cover_drive', 'pull', 'bowl_pace', 'pickup_throw', 'catch', 'run', 'idle'];
  const hashWords = new Uint32Array(2); const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
  let h1 = 0x811c9dc5, h2 = 0x01000193; const mixIn = x => { f64[0] = x; for (const w of u32) { h1 = Math.imul(h1 ^ w, 16777619) >>> 0; h2 = Math.imul(h2 + w, 2246822519) >>> 0; } };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let clip = 'idle', clipT = 0, tApply = 0; const N = 600;
  for (let f = 0; f < N; f++) {
    if (f % 45 === 0) { clip = clips[Math.floor(rnd() * clips.length)]; clipT = 0; }
    const cm = meta.clips[clip] || {}, dt = [1 / 60, 1 / 60, 1 / 30, 1 / 120, 0.021][f % 5];
    clipT += dt;
    rt.restore(clip);
    // the mixer's output: the rest pose turned a little, varying each frame (it rewrites every bone, as a playing clip does)
    bones.forEach((b, i) => { b.quaternion.copy(rest[i].q); b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3))); b.position.copy(rest[i].p); });
    holder.position.set(Math.sin(f * 0.05) * 3, 0, Math.cos(f * 0.031) * 2); holder.rotation.set(0, f * 0.02, 0);
    const tc = cm.contact_time ?? (cm.contact != null ? cm.contact / (meta.fps || 30) : null);
    const time = tc != null ? tc - 0.25 + (f % 45) / 45 * 0.5 : clipT;
    const ev = cm.events && Object.entries(cm.events).find(([, e]) => e.hand_R_gltf);
    const opts = { clip, time, lookTarget: f % 7 ? V(rnd() * 4 - 2, rnd() * 2, 3 + rnd() * 4) : null, springs: f % 11 !== 0, look: f % 13 !== 0 };
    if (tc != null) { opts.contactTarget = V(holder.position.x + 0.6, 1.0 + rnd() * 0.4, holder.position.z + 0.5); opts.warp = true; }
    if (ev) opts.handTargets = [{ event: ev[0], hand: ['R', 'L', 'both'][f % 3], target: V(holder.position.x + 0.3, 1.2, holder.position.z + 0.4) }], opts.time = ev[1].time - 0.1 + (f % 45) / 45 * 0.3, opts.warp = true;
    const t0 = performance.now(); const err = rt.apply(dt, opts); tApply += performance.now() - t0;
    mixIn(err); mixIn(rt.lastWarp);
    for (const b of bones) { for (const v of b.position.toArray()) mixIn(v); for (const v of b.quaternion.toArray()) mixIn(v); for (const v of b.scale.toArray()) mixIn(v); }
    if (f === 300) rt.bindPose();
  }
    return { hash: h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0'), us: tApply / N * 1000 };

}
const cur = run(runtimes.current), ref = run(runtimes.reference);
console.log(`rig runtime: 600 frames, ${cur.us.toFixed(1)} us per apply() (reference ${ref.us.toFixed(1)}), hash ${cur.hash} (reference ${ref.hash})`);
check(cur.hash === ref.hash, 'the runtime gives the same pose, bit for bit, as the reference runtime');
const art = fs.readFileSync(path.join(ROOT, 'art/scout/runtime/scout_rig.js'), 'utf8');
for (const c of ['smash/assets/scout/runtime/scout_rig.js', 'sixes/prototype/assets/scout/runtime/scout_rig.js'])
  check(fs.readFileSync(path.join(ROOT, c), 'utf8') === art, `${c} equals art/scout/runtime/scout_rig.js`);
console.log(fails ? `FAILED: ${fails}` : 'RIG RUNTIME ALL PASS'); process.exit(fails ? 1 : 0);
