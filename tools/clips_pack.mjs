#!/usr/bin/env node
// Scout's clip files, meshopt-compressed (the Scout Swing method): each game loads <name>.mo.glb first and the raw <name>.glb
// if that fails. The packed file is about a tenth of the raw one after gzip. Only the packing changes: no resample (-af 0), the
// constant tracks stay (-ac), the bone names stay (-kn). Rotations are 12-bit quaternions, so the keys move by under a degree.
//
//   node tools/clips_pack.mjs            check: every packed file is there, has the same clips, keys and times as its raw file,
//                                        and poses Scout within the limits below (key angle, joint and paw position, on every key
//                                        of every clip, and on the contact frame of every stroke). Exit 1 on a failure.
//   node tools/clips_pack.mjs --pack     pack the raw files again (npx gltfpack), then check. Run it after every new clip build:
//                                        a raw file that changed with an old packed file next to it fails the check.
//   --json <file>                        write the measures
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
export const CLIPS = ['smash/assets/scout/scout_clips.glb', 'sixes/prototype/assets/scout/scout_clips_cricket.glb'];
export const packedName = f => f.replace(/\.glb$/, '.mo.glb');
const GLTFPACK = ['-y', 'gltfpack@1.3.0'], PACK_ARGS = ['-cc', '-kn', '-ac', '-af', '0'];
const LIMIT = { keyDeg: 1, jointMm: 6, contactMm: 6 }; // the paw on a stroke's contact frame: 6 mm is well inside the ball

// three.js from the repo's node_modules, or the shared build tools (~/MM Studios/buildtools), one copy for the loader and the maths
function threeDir() {
  const tries = [ROOT, path.join(ROOT, '..', '..', 'scout-games'), path.join(ROOT, '..', '..', 'buildtools'), ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean).map(p => path.dirname(p))];
  for (const d of tries) { try { return path.dirname(path.dirname(createRequire(path.join(d, 'x.js')).resolve('three'))); } catch (e) { /* next */ } }
  throw new Error('three.js not found: run npm ci, or set NODE_PATH to a node_modules with three');
}
const TD = threeDir();
const THREE = await import(pathToFileURL(path.join(TD, 'build/three.module.js')).href);
const { GLTFLoader } = await import(pathToFileURL(path.join(TD, 'examples/jsm/loaders/GLTFLoader.js')).href);
// the browsers' copy of the decoder (core/vendor), as a data URL: node would warn that the .js file is not marked as a module
const { MeshoptDecoder } = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(ROOT, 'core/vendor/meshopt_decoder.module.js')).toString('base64'));
await MeshoptDecoder.ready;

const parse = buf => new Promise((res, rej) => { const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder); L.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej); });
const json = buf => JSON.parse(buf.slice(20, 20 + buf.readUInt32LE(12)).toString());

// every bone's local rotation and world position at clip time t
function poser(g) {
  const root = g.scene, bones = []; root.traverse(o => { if (o.isBone || (o.name && o !== root)) bones.push(o); });
  const mixer = new THREE.AnimationMixer(root); let act = null;
  return { bones, at(clip, t) { if (!act || act.getClip() !== clip) { mixer.stopAllAction(); act = mixer.clipAction(clip); act.play(); }
    mixer.setTime(t); root.updateMatrixWorld(true); const out = {};
    for (const b of bones) out[b.name] = { q: b.quaternion.clone(), p: new THREE.Vector3().setFromMatrixPosition(b.matrixWorld) };
    return out; } };
}

async function check(rel, meta) {
  const raw = path.join(ROOT, rel), mo = path.join(ROOT, packedName(rel)), r = { file: rel, ok: true, errors: [] };
  const bad = m => { r.ok = false; r.errors.push(m); };
  if (!fs.existsSync(mo)) { bad('no packed file ' + packedName(rel)); return r; }
  const rb = fs.readFileSync(raw), mb = fs.readFileSync(mo), [A, B] = await Promise.all([parse(rb), parse(mb)]);
  r.rawKB = Math.round(rb.length / 1024); r.packedKB = Math.round(mb.length / 1024);
  const zlib = await import('node:zlib'); r.rawGzKB = Math.round(zlib.gzipSync(rb, { level: 6 }).length / 1024); r.packedGzKB = Math.round(zlib.gzipSync(mb, { level: 6 }).length / 1024);
  // the games set each clip's length from scout_anims.json (frames / fps): the packed file keeps a clip with no motion as one key
  // per track, so its own length is 1/30 s. The raw file must already match that rule
  const fps = (meta && meta.fps) || 30, frames = n => meta && meta.clips[n] && meta.clips[n].frames;
  for (const a of A.animations) if (frames(a.name) && Math.abs(a.duration - frames(a.name) / fps) > 1e-3) bad(`${a.name}: raw length ${a.duration} is not ${frames(a.name)} frames`);
  for (const a of B.animations) if (frames(a.name) && a.duration < frames(a.name) / fps - 1e-3) a.duration = frames(a.name) / fps; // as rig.js: only ever longer
  const ext = json(mb).extensionsUsed || []; if (!ext.includes('EXT_meshopt_compression')) bad('the packed file is not meshopt-compressed');
  const names = c => c.animations.map(a => a.name).sort().join(',');
  if (names(A) !== names(B)) { bad('the clips differ from the raw file (pack it again)'); return r; }
  const PA = poser(A), PB = poser(B); let keyDeg = 0, jointMm = 0, contactMm = 0, worst = '', worstC = '';
  r.clips = A.animations.length; r.contact = [];
  for (const ca of A.animations) {
    const cb = B.animations.find(c => c.name === ca.name);
    if (Math.abs(ca.duration - cb.duration) > 1e-4) bad(`${ca.name}: duration ${ca.duration} vs ${cb.duration}`);
    // every key time of the raw clip (the union over its tracks), so each authored frame is compared
    const times = [...new Set(ca.tracks.flatMap(t => [...t.times].map(x => Math.round(x * 1e5) / 1e5)))].sort((x, y) => x - y);
    for (const t of times) {
      const a = PA.at(ca, t), b = PB.at(cb, t);
      for (const n in a) { if (!b[n]) { bad(`${ca.name}: bone ${n} missing`); continue; }
        const d = a[n].q.angleTo(b[n].q) * 180 / Math.PI, m = a[n].p.distanceTo(b[n].p) * 1000;
        if (d > keyDeg) { keyDeg = d; worst = `${ca.name} ${n} t=${t}`; } if (m > jointMm) { jointMm = m; worstC = `${ca.name} ${n} t=${t}`; } }
    }
    // a stroke's contact frame: the paws and the prop socket where the sim strikes the ball
    const cm = meta && meta.clips[ca.name];
    if (cm && cm.contact_time != null) { const a = PA.at(ca, cm.contact_time), b = PB.at(cb, cm.contact_time); let e = 0;
      for (const n in a) if (/hand|paw|prop|wrist/i.test(n) && b[n]) e = Math.max(e, a[n].p.distanceTo(b[n].p) * 1000);
      r.contact.push([ca.name, Math.round(e * 100) / 100]); contactMm = Math.max(contactMm, e); }
  }
  Object.assign(r, { keyDeg: +keyDeg.toFixed(3), worstKey: worst, jointMm: +jointMm.toFixed(2), worstJoint: worstC, contactMm: +contactMm.toFixed(2), strokes: r.contact.length });
  if (keyDeg > LIMIT.keyDeg) bad(`key error ${keyDeg.toFixed(2)} deg over ${LIMIT.keyDeg} (${worst})`);
  if (jointMm > LIMIT.jointMm) bad(`joint error ${jointMm.toFixed(1)} mm over ${LIMIT.jointMm} (${worstC})`);
  if (contactMm > LIMIT.contactMm) bad(`contact-frame paw error ${contactMm.toFixed(1)} mm over ${LIMIT.contactMm}`);
  return r;
}

if (argv.includes('--pack')) for (const rel of CLIPS) {
  const raw = path.join(ROOT, rel), mo = path.join(ROOT, packedName(rel));
  execFileSync('npx', [...GLTFPACK, '-i', raw, '-o', mo, ...PACK_ARGS], { stdio: 'inherit' });
}
const out = []; let fail = 0;
for (const rel of CLIPS) {
  const metaFile = path.join(ROOT, path.dirname(rel), 'scout_anims.json'), meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile)) : null;
  const r = await check(rel, meta); out.push(r); if (!r.ok) fail++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${rel}: ${r.rawKB} KB (${r.rawGzKB} KB gzip) -> ${r.packedKB} KB (${r.packedGzKB} KB gzip), ${r.clips} clips; key error max ${r.keyDeg} deg (${r.worstKey}); joint ${r.jointMm} mm (${r.worstJoint}); paws on ${r.strokes} contact frames ${r.contactMm} mm${r.errors.length ? '\n  ' + r.errors.join('\n  ') : ''}`);
}
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(out, null, 1));
process.exit(fail ? 1 : 0);
