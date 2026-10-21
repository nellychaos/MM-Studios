// Scout Sixes: the three.js renderer. It draws the world (the ground, Scout, the cast, the ball, the stumps); main.js keeps the
// 2D canvas on top (guides, HUD, pad) with the same camera, so the overlays line up. The sim never sees this file.
// Coordinates: the sim is x across (+ = off side for a right-hander), y along the pitch (+ = toward the keeper), z up. Its 2D camera
// puts +x on screen right, so the sim frame is mirrored against three.js: sim (x, y, z) -> three (x, z, y). That also lines up the
// MM Studios venue (venue3d.js puts the batter's stumps at venue y = -10.06, three z = +10.06) with no turn.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ScoutRuntime } from './assets/scout/runtime/scout_rig.js';
import { buildVenue, decorateBall, ballMinSize, CRICKET_BALL } from '../smash/venue3d.js';

const R = { ready: false, failed: false, error: null, sceneReady: false };
window.SixesR3 = R;
const v3 = (x, y, z) => new THREE.Vector3(x, z, y);
const Q = new URLSearchParams(location.search);
// Scout is modelled at 1.64 m to the ear tips with short limbs. The family scale (Smash) is 1.45x; the contact warp covers the rest.
const SCOUT_SCALE = 1.45;
const OUTLINE = 0x3a1a0a, SHADE = 0.62, RIM = 0xffd2b0;
// the cast: Scout bats in orange; everyone else is the same model in another fur (SIXES-SPEC section 4)
const FUR = { fielder: ['#d9cfc4', '#efe6dc'], umpire: ['#cdbfa8', '#e8e2d4'], partner: ['#e6d3bd', '#f3e8da'] };
const GROUND = { kolkata: 'kolkata', nw8: 'nw8', mcg: 'mcg', nets: 'nw8' }; // the nets ground is not built yet (request to the venue session)
let renderer, scene, camera, keyLight, meta, srcFull, srcCast, srcLight, isTouch = false;
let venue = null, venueKey = '', ball, ballDeco, ballShadow, trail, stumps = null, shadows = null, nShadow = 0;
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), _s4 = new THREE.Vector3(), _p4 = new THREE.Vector3();
const cast = { batter: null, partner: null, bowler: null, umpB: null, umpS: null, fielders: [] };
const gradient = (() => { const t = new THREE.DataTexture(new Uint8Array([Math.round(SHADE * 255), 255]), 2, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

// ---- materials: two-band toon with a rim on the shade side, and an inverted-hull outline (the Smash look) ----
function toonFrom(map, crease = false) {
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
const hullMat = hullFor(false), hullMatCrease = hullFor(true);
const furCache = {};
function recolour(tex, fur, inner) {
  const k = fur + inner; if (furCache[k]) return furCache[k];
  const img = tex.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const c2 = cv.getContext('2d'); c2.drawImage(img, 0, 0); const d = c2.getImageData(0, 0, cv.width, cv.height), a = d.data;
  const F = new THREE.Color(fur), I = new THREE.Color(inner);
  for (let i = 0; i < a.length; i += 4) { const r = a[i], g = a[i + 1], b = a[i + 2]; if (r > 180 && g < 170 && b < 120) { const t = g > 110 ? I : F; a[i] = t.r * 255; a[i + 1] = t.g * 255; a[i + 2] = t.b * 255; } }
  c2.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; return (furCache[k] = t);
}

// one rabbit: kind = 'scout' | 'partner' | 'fielder' | 'umpire'. Scout gets the full model; the cast gets LOD1; far = LOD2 with no outline
// and no face (deep fielders), so 14 rabbits stay inside the triangle budget (STYLE.md section 9)
const matCache = new Map();
function makeRabbit(kind, opts = {}) {
  const src = opts.far && srcLight ? srcLight : kind === 'scout' ? srcFull : srcCast || srcFull, root = SkeletonUtils.clone(src.scene), meshes = []; let face = null, bat = null;
  root.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.frustumCulled = false;
    if (o.name.startsWith('Scout_Face')) { if (opts.far) { o.visible = false; continue; } const m = o.material; face = o; o.material = new THREE.MeshBasicMaterial({ map: m.map, transparent: m.transparent, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); continue; }
    if (/^prop_racquet/.test(o.name) || o.parent && /^prop_racquet/.test(o.parent.name)) { o.visible = false; continue; }
    if (/^prop_bat/.test(o.name) || o.parent && /^prop_bat/.test(o.parent.name)) { if (!opts.bat) { o.visible = false; continue; } bat = o; }
    let map = o.material.map; const fur = FUR[kind];
    if (fur && map && !o.name.startsWith('prop_')) map = recolour(map, fur[0], fur[1]);
    const crease = !!o.geometry.attributes._outline, key = (map ? map.uuid : 'none') + crease;
    if (!matCache.has(key)) matCache.set(key, toonFrom(map, crease));
    o.material = matCache.get(key);
    if (!opts.far) { const h = o.clone(); h.material = crease ? hullMatCrease : hullMat; h.frustumCulled = false; o.parent.add(h); }
  }
  const holder = new THREE.Group(); holder.add(root); holder.scale.setScalar(SCOUT_SCALE); scene.add(holder);
  const anims = src.animations.length ? src.animations : srcFull.animations;
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const a of anims) { const act = mixer.clipAction(a); act.play(); act.setEffectiveWeight(0); act.paused = true; acts[a.name] = act; }
  const rt = new ScoutRuntime(THREE, root, meta);
  return { kind, holder, root, mixer, acts, rt, face, bat, shadow: nShadow++, w: {}, blinkT: 0, cur: 'idle', ph: Math.random() * 6, x: 0, y: 0, f: 0 };
}
function setClip(pl, name, time, fade) {
  if (!pl.acts[name]) name = 'idle';
  for (const [n, act] of Object.entries(pl.acts)) {
    const target = n === name ? 1 : 0; pl.w[n] = (pl.w[n] ?? 0) + (target - (pl.w[n] ?? 0)) * fade;
    if (pl.w[n] < 1e-3) pl.w[n] = 0;
    act.setEffectiveWeight(pl.w[n]); if (n === name) act.time = Math.max(0, Math.min(time, act.getClip().duration - 1e-3));
  }
  pl.cur = name;
}
const clipLen = (pl, n) => (pl.acts[n] ? pl.acts[n].getClip().duration : 2);
// place a rabbit at sim (x, y), facing yaw (three.js radians about +Y; 0 = facing sim +y, the keeper's end)
function place(pl, x, y, yaw, show = true) {
  pl.holder.visible = show;
  shadows.setMatrixAt(pl.shadow, _m4.compose(_p4.set(x, 0.006, y), _q4, _s4.setScalar(show ? 1 : 0))); shadows.instanceMatrix.needsUpdate = true;
  if (!show) return;
  pl.holder.position.copy(v3(x, y, 0)); pl.holder.rotation.set(0, yaw, 0);
}
const yawTo = (x, y, tx, ty) => Math.atan2(tx - x, ty - y); // three: rotation.y turns model +Z (sim +y) toward (dx, dy)
// a generic pose for the cast: idle or the ready crouch, with a running bob and lean on top (no run clip yet)
function poseCast(pl, dt, now, { moving = 0, ready = false, look = null, clip = null, time = 0 } = {}) {
  const name = clip || (ready && pl.acts.ready ? 'ready' : 'idle');
  const t = clip ? time : ((now / 1000 + pl.ph) % clipLen(pl, name));
  pl.rt.restore(name); setClip(pl, name, t, name === pl.cur ? 0.35 : 0.2); pl.mixer.update(0);
  if (moving > 0.6) { pl.bob = (pl.bob || 0) + moving * dt * 2.6; pl.holder.position.y += Math.abs(Math.sin(pl.bob)) * 0.06 * Math.min(1, moving / 4); pl.holder.rotation.z = Math.sin(pl.bob) * 0.07 * Math.min(1, moving / 4); }
  pl.rt.apply(dt, { clip: clip || null, time: t, lookTarget: look, warp: false, look: !!look, springs: true });
}

// ---- stumps and bails: the game's own, so a bowled ball can knock them over (ported from the live Sixes stump physics, simplified) ----
function buildStumps(C) {
  const g = new THREE.Group(), mat = toonFrom(null); mat.color = new THREE.Color('#efe8d8');
  const sH = C.stumpH, r = 0.018, half = C.stumpHalfW - r, sGeo = new THREE.CylinderGeometry(r, r * 0.9, sH, 8), bGeo = new THREE.CylinderGeometry(0.008, 0.008, half + 0.01, 6);
  bGeo.rotateZ(Math.PI / 2);
  const ends = [], sIM = new THREE.InstancedMesh(sGeo, mat, 6), bIM = new THREE.InstancedMesh(bGeo, mat, 4); g.add(sIM, bIM); sIM.frustumCulled = bIM.frustumCulled = false; // 2 draw calls for all of them
  let ns = 0, nb = 0; const one = new THREE.Vector3(1, 1, 1);
  const draw = B => { B.im.setMatrixAt(B.i, _m4.compose(B.p, B.q, one)); B.im.instanceMatrix.needsUpdate = true; };
  for (const sy of [C.stumpsY, -C.stumpsY]) {
    const bodies = [];
    for (const k of [-1, 0, 1]) { bodies.push({ im: sIM, i: ns++, kind: 'stump', rest: v3(k * half, sy, sH / 2), p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), free: false }); }
    for (const k of [-0.5, 0.5]) { bodies.push({ im: bIM, i: nb++, kind: 'bail', rest: v3(k * half, sy, sH + 0.012), p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), free: false }); }
    ends.push(bodies);
  }
  const reset = () => { for (const B of ends.flat()) { B.p.copy(B.rest); B.v.set(0, 0, 0); B.w.set(0, 0, 0); B.q.identity(); B.free = false; draw(B); } };
  reset(); scene.add(g);
  const hash = (a, b) => { let h = Math.imul((a >>> 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 7, 0xC2B2AE35); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  let lastS = null, broken = false; const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3();
  return {
    group: g, reset,
    update(S, dt) {
      if (S !== lastS) { lastS = S; broken = false; reset(); }
      const imp = S.result && /BOWLED/.test(S.result.how || '') && S.result.impact;
      if (imp && !broken) { broken = true; const sd = S.seed, end = ends[0], v = Math.hypot(imp.vx, imp.vy, imp.vz || 0);
        end.forEach((B, i) => { B.free = true; const near = B.kind === 'bail' ? 1 : Math.max(0, 1 - Math.abs(B.rest.x - imp.x) / 0.15);
          if (B.kind === 'bail') { B.v.set((i % 2 ? 1 : -1) * (0.6 + hash(sd, 20 + i)), 3.4 + 2.2 * hash(sd, 30 + i), (2.2 + 2.5 * hash(sd, 40 + i)) * Math.sign(imp.vy || 1)); B.w.set((hash(sd, 50 + i) - 0.5) * 40, 25, (hash(sd, 60 + i) - 0.5) * 30); }
          else { B.v.set(imp.vx * 0.05 * near, 0, Math.abs(imp.vy) * 0.08 * near + 0.02 * v * near); B.w.set(near * (5 + 4 * hash(sd, 70 + i)), 0, -imp.vx * near); } }); }
      for (const B of ends.flat()) {
        if (!B.free) continue;
        B.v.y -= 9.81 * dt; B.p.addScaledVector(B.v, dt);
        const wl = B.w.length(); if (wl > 1e-5) { tmpQ.setFromAxisAngle(tmpV.copy(B.w).divideScalar(wl), wl * dt); B.q.premultiply(tmpQ).normalize(); }
        const floor = B.kind === 'bail' ? 0.008 : 0.02; if (B.p.y < floor) { B.p.y = floor; B.v.y = Math.abs(B.v.y) * 0.3; B.v.x *= 0.7; B.v.z *= 0.7; B.w.multiplyScalar(0.8); }
        draw(B);
      }
    }
  };
}

// ---- the ground ----
function buildGround(C, key) {
  const vk = GROUND[key] || 'mcg'; if (vk === venueKey && venue) return;
  if (venue) { scene.remove(venue.group); venue.dispose(); }
  venue = buildVenue(THREE, vk, C, { scene, renderer, keyLight, base: '../smash/assets/venues/', boundary: C.boundaryR, stumps: false, umpires: false, tier: isTouch ? 'phone' : undefined, sky: Q.get('sky') || undefined });
  scene.add(venue.group); venueKey = vk;
  const bc = CRICKET_BALL[venue.venue && venue.venue.ball] || CRICKET_BALL.red;
  ball.material.color.set(bc.color); if (ball.children[0] && ball.children[0].material.uniforms && ball.children[0].material.uniforms.uCol) ball.children[0].material.uniforms.uCol.value.set(bc.outline);
  R.lastScore = '';
}

// ---- init ----
R.init = async (canvas, C) => {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x15161c);
    scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x15161c, 120, 360);
    camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
    keyLight = new THREE.DirectionalLight(0xffffff, Math.PI); keyLight.position.set(-6, 14, 8); scene.add(keyLight, keyLight.target);
    meta = await fetch('assets/scout/scout_anims.json').then(r => r.json());
    isTouch = matchMedia('(pointer: coarse)').matches;
    const loader = new GLTFLoader(), full = 'assets/scout/scout.glb';
    // phones: the light mesh plus the clips-only file for Scout, the lightest mesh for the cast; the full model if a file is missing
    const [lod1, lod2, clips] = await Promise.all(['scout_lod1.glb', 'scout_lod2.glb', 'scout_clips.glb'].map(f => loader.loadAsync('assets/scout/' + f).catch(() => null)));
    if (isTouch && lod1 && clips) { lod1.animations = clips.animations; srcFull = lod1; } else srcFull = await loader.loadAsync(full);
    const anims = (clips || srcFull).animations;
    if (lod1) { lod1.animations = anims; srcCast = lod1; }
    if (lod2) { lod2.animations = anims; srcLight = lod2; }
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 10), new THREE.MeshBasicMaterial({ color: 0xc3142c })); scene.add(ball);
    ballDeco = decorateBall(THREE, ball);
    ballShadow = -1; // the ball's shadow is a slot in the shared shadow mesh (set after the rabbits)
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(28 * 3), 3));
    trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xffdcb4, transparent: true, opacity: 0.35 })); scene.add(trail);
    shadows = new THREE.InstancedMesh(new THREE.CircleGeometry(0.4 * SCOUT_SCALE, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }), 24);
    shadows.frustumCulled = false; for (let i = 0; i < 24; i++) shadows.setMatrixAt(i, _m4.makeScale(0, 0, 0)); scene.add(shadows); // every rabbit's shadow in one draw call
    cast.batter = makeRabbit('scout', { bat: true }); cast.partner = makeRabbit('partner', { bat: true, far: isTouch });
    cast.bowler = makeRabbit('fielder', { far: isTouch }); cast.umpB = makeRabbit('umpire', { far: isTouch }); cast.umpS = makeRabbit('umpire', { far: !!srcLight });
    ballShadow = nShadow++;
    stumps = buildStumps(C);
    R.ready = true;
  } catch (e) { R.failed = true; R.error = String(e && e.message || e); console.warn('3D renderer unavailable, using 2D:', e); }
};

// fielders: the near ring keeps the full model and outline; deep fielders use the light mesh with no outline (phone budget)
function syncFielders(S) {
  while (cast.fielders.length < S.fielders.length) { const i = cast.fielders.length, F = S.fielders[i], far = !!srcLight && (isTouch ? F.kind !== 'keeper' : F.kind === 'deep');
    cast.fielders.push(makeRabbit('fielder', { far })); }
  cast.fielders.forEach((pl, i) => { if (i >= S.fielders.length) place(pl, 0, 0, 0, false); });
}

// ---- the batter: the stroke clip timed by the sim, the bat sweet spot warped onto the ball at contact ----
// Only cover_drive exists as a stroke clip so far; every stroke uses it, and the warp finds the ball (Nelson, 2026-10-21).
const STROKE_CLIP = {};
function strokeClip(pl, gram) { const n = STROKE_CLIP[gram] || gram; return pl.acts[n] ? n : 'cover_drive'; }
function updateBatter(G, S, C, dt, now) {
  const pl = cast.batter, b = S.bat, sw = b.swing, hz = C.hz, kit = b.kit;
  const line = C.batX + (b.shift || 0), crease = C.stumpsY - (C.crease || 1.22);
  // stance: side-on (chest to the off side), the back foot just inside the crease; weight moves the body along the pitch
  const stride = b.hx >= 0 ? -0.35 * b.hx : 0.25 * -b.hx;
  // the cricket clips face the bowler (glTF +Z) with the chest to the off side (glTF -X): turned 180 degrees, that is sim -y and sim +x
  let x = line - 0.42, y = crease + 0.3 + stride, yaw = Math.PI, name = 'bat_stance', time = (now / 1000) % clipLen(pl, 'bat_stance'), contact = null, clip = null;
  // running between the wickets: Scout carries the bat down the pitch (the sim's striker runner)
  const run = S.hit && S.run && S.run.s && S.run.s.start != null ? S.run : null;
  if (run && S.tick >= run.s.start) {
    const p = run.s.p, L = run.L; x = -0.6; y = crease - p * (2 * crease) / L; yaw = Math.abs(run.s.v) > 0.3 ? (run.s.v > 0 ? Math.PI : 0) : Math.PI;
    place(pl, x, y, yaw); poseCast(pl, dt, now, { moving: Math.abs(run.s.v), ready: false }); return;
  }
  const cm = meta.clips.cover_drive, tc = cm ? cm.contact_time : 0.83;
  if (sw) {
    clip = strokeClip(pl, sw.gram); const dur = window.ScoutSim.swingDur(C, sw.speed, kit), el = (S.tick - sw.tick) / hz, pre = Math.min(tc, 0.45);
    // the backlift before the swing is the clip up to (tc - pre); the swing itself is scrubbed so the clip's contact lands on the sim's
    time = el < dur ? (tc - pre) + (el / dur) * pre : tc + (el - dur);
    name = clip; if (Math.abs(time - tc) < 0.25 && S.ball) contact = v3(S.ball.x, S.ball.y, S.ball.z);
  } else if (!b.leave && S.tick >= S.releaseTick - 0.15 * hz && !S.hit) {
    // the backlift starts as the bowler lets go: the first part of the stroke clip, held at the top
    name = 'cover_drive'; clip = name; time = Math.min(tc - 0.45, Math.max(0, (S.tick - S.releaseTick) / hz + 0.15) * 1.2);
  }
  // stand where the clip's own contact point meets the planned contact (the sim's crossing for this footwork and swing), so the warp
  // only corrects the timing and line error. Moves in from the guard through the backlift.
  if (clip && meta.clips[clip] && meta.clips[clip].contact_point_gltf && G.predFor) {
    const P = G.predFor(b.hx, sw || undefined), cr = P && P.cross;
    if (cr) { const m = meta.clips[clip].contact_point_gltf, ox = m[2] * SCOUT_SCALE * Math.sin(yaw) + m[0] * SCOUT_SCALE * Math.cos(yaw), oy = m[2] * SCOUT_SCALE * Math.cos(yaw) - m[0] * SCOUT_SCALE * Math.sin(yaw);
      const k = Math.min(1, Math.max(0, time / Math.max(0.01, tc - 0.2))), u = k * k * (3 - 2 * k); x += (cr.x - ox - x) * u; y += (cr.y - oy - y) * u; } }
  place(pl, x, y, yaw);
  pl.rt.restore(name); setClip(pl, name, time, name === pl.cur ? 0.4 : 0.3); pl.mixer.update(0);
  const look = S.ball && S.phase !== 'runup' ? v3(S.ball.x, S.ball.y, Math.max(0.2, S.ball.z)) : v3(0, -C.stumpsY, 1.6);
  if (contact && meta.clips[name] && meta.clips[name].contact_point_gltf) { pl.root.updateMatrixWorld(true); const cp = pl.root.localToWorld(new THREE.Vector3().fromArray(meta.clips[name].contact_point_gltf));
    R.dbg = { cp: cp.toArray().map(v => +v.toFixed(2)), ball: contact.toArray().map(v => +v.toFixed(2)), dist: +cp.distanceTo(contact).toFixed(2), time: +time.toFixed(3) }; }
  pl.rt.apply(dt, { clip: clip, time, contactTarget: contact, lookTarget: look, warp: !!contact, look: !sw, springs: true });
  faceMood(pl, dt, S, G);
}
function faceMood(pl, dt, S, G) {
  if (!pl.face || !pl.face.morphTargetDictionary) return;
  const d = pl.face.morphTargetDictionary, inf = pl.face.morphTargetInfluences, set = (k, v) => { if (d[k] != null) inf[d[k]] += (v - inf[d[k]]) * 0.25; };
  const R0 = S.phase === 'done' && S.result, good = R0 && !R0.out && R0.runs >= 4, bad = R0 && R0.out, focus = S.phase === 'runup' || S.phase === 'flight';
  set('happy', good ? 1 : 0); set('mouth_smile', good ? 1 : 0); set('sad', bad ? 1 : 0); set('mouth_frown', bad ? 0.8 : 0); set('focus', focus ? 0.7 : 0);
  pl.blinkT -= dt; if (pl.blinkT < -0.12) pl.blinkT = 2 + Math.random() * 3; if (d.blink != null) inf[d.blink] = pl.blinkT < 0 ? 1 : 0;
}

// ---- the bowler: runs in, delivers (the serve clip stands in for a delivery until a bowling clip exists), follows through ----
function updateBowler(S, C, dt, now) {
  const pl = cast.bowler, hz = C.hz, rel = S.releaseTick, t = (S.tick - rel) / hz, sm = meta.clips.serve, tcS = sm ? sm.contact_time : 1.1;
  const runV = S.d.kind === 'spin' ? 3 : 7.2, xr = 0.6, last = 0.6; // the last 0.6 s before release is the delivery stride
  let y, moving = 0, clip = null, time = 0, x = xr;
  if (t < -last) { y = C.releaseY - last * runV * 0.5 + (t + last) * runV; moving = runV; }
  else if (t < 0.75) { y = C.releaseY + Math.min(0, t) * runV * 0.5 + Math.max(0, t) * 1.6; clip = 'serve'; time = tcS + t; }
  else { y = C.releaseY + 1.2 + Math.min(2.5, (t - 0.75) * 1.5); x = xr + Math.min(1.6, (t - 0.75) * 1.0); moving = t < 2.4 ? 1.5 : 0; }
  place(cast.bowler, x, y, 0);
  poseCast(pl, dt, now, { moving, clip: moving ? null : clip, time, look: S.ball && t > 0 ? v3(S.ball.x, S.ball.y, Math.max(0.3, S.ball.z)) : null });
}

// ---- per-frame ----
R.render = (G, cam, C) => {
  if (!R.ready) return;
  const S = G.S, W = innerWidth, H = innerHeight, cv = renderer.domElement, dpr = Math.min(2, devicePixelRatio || 1), now = performance.now();
  const dt = Math.min(0.05, (now - (R.lastT || now)) / 1000); R.lastT = now;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) renderer.setSize(W, H, false);
  buildGround(C, G.venue);
  camera.fov = cam.fov; camera.aspect = W / H; camera.up.set(0, 1, 0); camera.position.copy(v3(...cam.eye)); camera.lookAt(v3(...cam.tgt)); camera.updateProjectionMatrix();
  // the scoreboard and the crowd
  const sc = C.nets ? 'NETS\nPRACTICE' : `SCOUT XI  ${G.runs}/${G.wkts}\n${Math.floor(G.ball / 6)}.${G.ball % 6} OVERS`;
  if (sc !== R.lastScore) { venue.updateScoreboard(sc); R.lastScore = sc; }
  if (S.phase === 'done' && S !== R.cheered && S.result) { R.cheered = S; const how = S.result.how || ''; if (/FOUR|SIX/.test(how)) venue.cheer(1); else if (S.result.out && !C.nets) venue.cheer(0.8); }
  venue.update(dt, { now, camera, W, H });
  stumps.update(S, dt);
  // Scout, the partner, the bowler, the umpires, the fielders
  updateBatter(G, S, C, dt, now);
  const nsY = -(C.stumpsY - (C.crease || 1.22)), run = S.hit && S.run && S.run.n && S.run.n.start != null && S.tick >= S.run.n.start ? S.run : null;
  if (run) { const y = nsY + run.n.p * (2 * (C.stumpsY - (C.crease || 1.22))) / run.L; place(cast.partner, -1.0, y, run.n.v < -0.3 ? Math.PI : 0); poseCast(cast.partner, dt, now, { moving: Math.abs(run.n.v) }); }
  else { place(cast.partner, -1.6, nsY - 0.6, Math.PI / 2 + 0.6, !C.nets); poseCast(cast.partner, dt, now, { look: S.ball ? v3(S.ball.x, S.ball.y, Math.max(0.3, S.ball.z)) : null }); }
  const showBowler = !C.nets || !window.__netsMachine;
  if (showBowler) updateBowler(S, C, dt, now); else place(cast.bowler, 0, 0, 0, false);
  place(cast.umpB, -0.55, -C.stumpsY - 3, 0, !C.nets || !!window.__netsUmpire); if (cast.umpB.holder.visible) poseCast(cast.umpB, dt, now, { look: S.ball && S.hit ? v3(S.ball.x, S.ball.y, S.ball.z) : null });
  place(cast.umpS, -17.5, C.stumpsY - 0.8, Math.PI / 2, !C.nets); if (cast.umpS.holder.visible) poseCast(cast.umpS, dt, now, {});
  syncFielders(S);
  S.fielders.forEach((F, i) => { const pl = cast.fielders[i], sp = Math.hypot(F.vx || 0, F.vy || 0);
    const tx = S.hit ? S.ball.x : 0, ty = S.hit ? S.ball.y : C.stumpsY - 1.2;
    place(pl, F.x, F.y, sp > 0.5 ? yawTo(0, 0, F.vx, F.vy) : yawTo(F.x, F.y, tx, ty), !C.nets);
    if (pl.holder.visible) poseCast(pl, dt, now, { moving: sp, ready: S.phase !== 'done' && (S.phase === 'flight' || S.phase === 'hit' || S.tick > S.releaseTick - 0.8 * C.hz) }); });
  // the ball
  const B = S.ball, showBall = !!B && (S.phase !== 'runup' || S.tick >= S.releaseTick);
  ball.visible = showBall; const bs = showBall ? (1 + Math.min(1.2, B.z * 0.3)) * 0.06 : 0; // the ball's shadow: grows and fades as it rises
  shadows.setMatrixAt(ballShadow, _m4.compose(_p4.set(B ? B.x : 0, 0.007, B ? B.y : 0), _q4, _s4.setScalar(bs))); shadows.instanceMatrix.needsUpdate = true;
  if (showBall) { ball.position.copy(v3(B.x, B.y, Math.max(C.ballR, B.z)));
    ball.scale.setScalar(1); ballDeco.setResolution(W * dpr, H * dpr); ball.scale.multiplyScalar(ballMinSize(ball, camera, H, C.ballR)); }
  const T = G.ballTrail || [], tp = trail.geometry.attributes.position; for (let i = 0; i < 28; i++) { const q = T[Math.max(0, T.length - 28 + i)] || T[0] || [0, 0, -9]; tp.setXYZ(i, q[0], q[2], q[1]); } tp.needsUpdate = true; trail.visible = showBall && T.length > 2;
  renderer.render(scene, camera);
  if (!R.sceneReady) { R.sceneReady = true; if (window.__veil) window.__veil(false); }
};
R.stats = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, venue: venue && venue.info(), touch: isTouch });

// the hooks main.js already calls (the names of the live build's renderer)
window.__render3d = (G, cam, C) => R.render(G, cam, C);
window.__rebuildStadium = (C, key) => { if (R.ready) buildGround(C, key); };
window.__setStadiumQuality = () => {};
window.__sceneReady = () => !R.ready || R.sceneReady;
R.init(document.getElementById('gl'), window.__getC ? window.__getC() : window.SCOUT_CFG).then(() => { window.__r3ready = R.ready; });
