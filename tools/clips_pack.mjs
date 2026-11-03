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
export const CLIPS = ['smash/assets/scout/scout_clips.glb', 'sixes/prototype/assets/scout/scout_clips_cricket.glb', 'golf-v3/assets/scout/scout_clips_golf.glb'];
// a game's clip file cut from the full one (art/scout/scout_clips.glb) by this tool: --pack writes it (only these clips, every value
// copied as it is), the check fails when it no longer matches the full file. Smash and Sixes get theirs from
// Blender (art/scout/scripts/export_split.py). Swing plays only these (golf-v3/scout.js: the stance, idle and the emotes)
export const SUBSETS = [{ out: 'golf-v3/assets/scout/scout_clips_golf.glb', from: 'art/scout/scout_clips.glb', meta: 'art/scout/scout_anims.json',
  clips: ['bat_stance', 'idle', 'celebrate', 'celebrate_bat', 'groan', 'wipe_brow', 'dejected', 'walkback_shrug'] }];
const metaFile = rel => { const s = SUBSETS.find(x => x.out === rel); return path.join(ROOT, s ? s.meta : path.join(path.dirname(rel), 'scout_anims.json')); };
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

// a GLB with only some of its animations: the kept clips and the skin, and only the data they use, byte for byte (gltfpack -noq
// would thin the keys: up to 0.8 degrees off). Clip files hold no mesh, so the accessors are the clips' and the skin's
function keepClips(buf, names) {
  const L = buf.readUInt32LE(12), j = JSON.parse(buf.slice(20, 20 + L).toString()), bin = buf.slice(28 + L, 28 + L + buf.readUInt32LE(20 + L));
  j.animations = j.animations.filter(a => names.includes(a.name));
  const acc = new Map(), use = i => { if (i != null && !acc.has(i)) acc.set(i, acc.size); return acc.get(i); };
  for (const a of j.animations) for (const sm of a.samplers) { sm.input = use(sm.input); sm.output = use(sm.output); }
  for (const sk of j.skins || []) if (sk.inverseBindMatrices != null) sk.inverseBindMatrices = use(sk.inverseBindMatrices);
  const views = [], parts = []; let off = 0;
  j.accessors = [...acc.keys()].map(i => { const a = { ...j.accessors[i] }, v = j.bufferViews[a.bufferView], bytes = bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    const nv = { buffer: 0, byteOffset: off, byteLength: v.byteLength }; if (v.byteStride) nv.byteStride = v.byteStride; a.bufferView = views.push(nv) - 1;
    const pad = (4 - v.byteLength % 4) % 4; parts.push(bytes, Buffer.alloc(pad)); off += v.byteLength + pad; return a; });
  j.bufferViews = views; j.buffers = [{ byteLength: off }];
  let js = Buffer.from(JSON.stringify(j)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - js.length % 4, 0x20)]);
  const nb = Buffer.concat(parts), head = Buffer.alloc(20), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + js.length + 8 + nb.length, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  bh.writeUInt32LE(nb.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, js, bh, nb]);
}
// the cut file against the full one: the same clips, and every track's times and values exactly the same
async function checkSubset(S) {
  const r = { file: S.out, ok: true, errors: [] }, bad = m => { r.ok = false; r.errors.push(m); };
  if (!fs.existsSync(path.join(ROOT, S.out))) { bad('missing: run node tools/clips_pack.mjs --pack'); return r; }
  const [F, C] = await Promise.all([parse(fs.readFileSync(path.join(ROOT, S.from))), parse(fs.readFileSync(path.join(ROOT, S.out)))]);
  const have = C.animations.map(a => a.name).sort().join(','), want = [...S.clips].sort().join(',');
  if (have !== want) { bad(`clips ${have}, not ${want} (run --pack)`); return r; }
  let tracks = 0; const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
  for (const cc of C.animations) { const cf = F.animations.find(a => a.name === cc.name); if (!cf) { bad(cc.name + ' is not in ' + S.from); continue; }
    if (cf.tracks.length !== cc.tracks.length) bad(`${cc.name}: ${cc.tracks.length} tracks, ${cf.tracks.length} in ${S.from} (run --pack)`);
    for (const t of cf.tracks) { const u = cc.tracks.find(x => x.name === t.name); tracks++;
      if (!u || !same(t.times, u.times) || !same(t.values, u.values)) { bad(`${cc.name} ${t.name} differs from ${S.from} (run --pack)`); break; } } }
  r.msg = `${C.animations.length} clips, ${tracks} tracks, every key the same as in ${S.from}`; return r;
}

if (argv.includes('--pack')) for (const S of SUBSETS) {
  fs.mkdirSync(path.dirname(path.join(ROOT, S.out)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, S.out), keepClips(fs.readFileSync(path.join(ROOT, S.from)), S.clips));
}
if (argv.includes('--pack')) for (const rel of CLIPS) {
  const raw = path.join(ROOT, rel), mo = path.join(ROOT, packedName(rel));
  execFileSync('npx', [...GLTFPACK, '-i', raw, '-o', mo, ...PACK_ARGS], { stdio: 'inherit' });
}
const out = []; let fail = 0;
for (const S of SUBSETS) { const r = await checkSubset(S); out.push(r); if (!r.ok) fail++; console.log(`${r.ok ? 'PASS' : 'FAIL'} ${S.out}: ${r.ok ? r.msg : r.errors.join('; ')}`); }
for (const rel of CLIPS) {
  const mf = metaFile(rel), meta = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf)) : null;
  const r = await check(rel, meta); out.push(r); if (!r.ok) fail++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${rel}: ${r.rawKB} KB (${r.rawGzKB} KB gzip) -> ${r.packedKB} KB (${r.packedGzKB} KB gzip), ${r.clips} clips; key error max ${r.keyDeg} deg (${r.worstKey}); joint ${r.jointMm} mm (${r.worstJoint}); paws on ${r.strokes} contact frames ${r.contactMm} mm${r.errors.length ? '\n  ' + r.errors.join('\n  ') : ''}`);
}
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(out, null, 1));
process.exit(fail ? 1 : 0);
