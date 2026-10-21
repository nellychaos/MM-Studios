// Scout Smash: the three.js renderer. It draws the world (court, stadium, players, ball, effects); the 2D canvas on top
// keeps the HUD, guides and rings. Both use the same camera, so the overlays line up. The sim never sees this file.
// Coordinates: the sim is x across, y along the court (Scout at y < 0), z up. three.js is y up, so sim (x, y, z) -> (x, z, -y).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ScoutRuntime } from './assets/scout/runtime/scout_rig.js';
import { buildVenue, decorateBall, ballMinSize } from './venue3d.js';
import { buildRacquet, ballFor, ballMaterial, spinBall, racquetHeroCanvas } from './kit3d.js';

const R = { ready: false, failed: false, error: null };
window.SmashR3 = R;
window.SmashKit = { racquetHeroCanvas }; // the kit menu picture (game.js draws it when the 3D renderer is loaded)
const v3 = (x, y, z) => new THREE.Vector3(x, z, -y);
// Scout is modelled at 1.64 m to the ear tips with short limbs; the sim uses human contact heights (forehand 0.95 m,
// serve 2.75 m). At 1.45x the clips meet the sim within the rig's warp limit (forehand 1.02 m, serve 2.40 m + warp).
const SCOUT_SCALE = 1.45;
const OUTLINE = 0x3a1a0a, SHADE = 0.62, RIM = 0xffd2b0, BANDS_AT = 0.0;
let renderer, scene, camera, keyLight, C, K, meta, gltfSrc;
let venue = null, worldKey = '', ballKey = '', isTouch = false, ball, ballDeco, ballShadow, trail, parts;
const players = {};
// phones: a weak signal can drop a download, so each file gets three tries with a pause between them
const retry = async (fn, tries = 3) => { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i >= tries - 1) throw e; await new Promise(r => setTimeout(r, 1200 * (i + 1))); } } };
// adaptive resolution: the pixel ratio steps down when the frame rate drops below about 45 fps and back up when it is smooth
const maxPR = () => Math.min(2, devicePixelRatio || 1);
let pixelRatio = 1; const perf = { sum: 0, n: 0, smooth: 0 };
function adaptQuality(dt) {
  if (!(dt > 0) || dt > 0.25) return;                       // a tab switch or a hitch is not a frame rate
  perf.sum += dt; perf.n++; if (perf.sum < 2) return;
  const avg = perf.sum / perf.n; perf.sum = 0; perf.n = 0;
  if (avg > 1 / 45 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); perf.smooth = 0; }
  else if (avg < 1 / 57 && pixelRatio < maxPR()) { if (++perf.smooth >= 3) { pixelRatio = Math.min(maxPR(), pixelRatio + 0.25); perf.smooth = 0; } }
  else perf.smooth = 0;
  R.perf = { fps: Math.round(1 / avg), pixelRatio };
}
const gradient = (() => { const t = new THREE.DataTexture(new Uint8Array([Math.round(SHADE * 255), 255]), 2, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

// ---- materials: two-band toon with a rim on the shade side, and an inverted-hull outline (as in the art viewer) ----
// crease: the body mesh carries a float _outline attribute (0 in armpits, between the legs and at the ear roots, 1 elsewhere).
// It scales the rim and the outline push-out, which removes the slivers in the creases. Props have no such attribute.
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
  m.customProgramCacheKey = () => (crease ? 'scout-toon-crease' : 'scout-toon'); // the hook source is the same for both, so tell the cache apart
  return m;
}
const hullFor = crease => { const m = new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + (crease ? '\nattribute float _outline;' : ''))
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.009' + (crease ? ' * _outline;' : ';')); };
  m.customProgramCacheKey = () => (crease ? 'scout-hull-crease' : 'scout-hull'); return m; };
const hullMat = hullFor(false), hullMatCrease = hullFor(true);

// recolour the palette texture for the opponent (cream fur instead of orange)
function recolour(tex, fur, inner) {
  const img = tex.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const c2 = cv.getContext('2d'); c2.drawImage(img, 0, 0); const d = c2.getImageData(0, 0, cv.width, cv.height), a = d.data;
  const F = new THREE.Color(fur), I = new THREE.Color(inner);
  for (let i = 0; i < a.length; i += 4) { const r = a[i], g = a[i + 1], b = a[i + 2]; if (r > 180 && g < 170 && b < 120) { const tgt = g > 110 ? I : F; a[i] = tgt.r * 255; a[i + 1] = tgt.g * 255; a[i + 2] = tgt.b * 255; } }
  c2.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; return t;
}

function makePlayer(who) {
  const root = SkeletonUtils.clone(gltfSrc.scene), meshes = []; let face = null;
  root.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.frustumCulled = false;
    if (o.name.startsWith('Scout_Face')) { const m = o.material; face = o; o.material = new THREE.MeshBasicMaterial({ map: m.map, transparent: m.transparent, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); continue; }
    if (/^prop_(bat|racquet)/.test(o.name) || o.parent && /^prop_(bat|racquet)/.test(o.parent.name)) { o.visible = false; continue; } // the kit racquet (kit3d.js) replaces prop_racquet
    let map = o.material.map; if (who === 'O' && map && !o.name.startsWith('prop_')) map = recolour(map, '#d9cfc4', '#efe6dc');
    const crease = !!o.geometry.attributes._outline; o.material = toonFrom(map, crease);
    const h = o.clone(); h.material = crease ? hullMatCrease : hullMat; h.frustumCulled = false; o.parent.add(h);
  }
  const holder = new THREE.Group(); holder.add(root); holder.scale.setScalar(SCOUT_SCALE); scene.add(holder);
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const a of gltfSrc.animations) { const act = mixer.clipAction(a); act.play(); act.setEffectiveWeight(0); act.paused = true; acts[a.name] = act; }
  const rt = new ScoutRuntime(THREE, root, meta);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42 * SCOUT_SCALE, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.006; scene.add(shadow);
  return { who, holder, root, mixer, acts, rt, face, shadow, w: {}, blinkT: 0, cur: 'idle', socket: root.getObjectByName('hand_R_prop'), racquet: null, racquetKey: null };
}

// ---- the venue: court, net, stadium, crowd and sky come from venue3d.js (art/venues/STYLE.md); rebuilt when the surface changes.
// It also turns the stadium at the change of ends, hides the stand the camera sits in, and sets the fog, clear colour and key light.
function buildWorld(key) {
  if (venue) { scene.remove(venue.group); venue.dispose(); }
  venue = buildVenue(THREE, key, C, { scene, renderer, keyLight, sky: new URLSearchParams(location.search).get('sky') || undefined });
  scene.add(venue.group);
}

// ---- init ----
R.init = async (canvas, cfg) => {
  try {
    C = cfg; K = C.court;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    pixelRatio = maxPR(); renderer.setPixelRatio(pixelRatio); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x15161c);
    scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x15161c, 60, 110);
    camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    keyLight = new THREE.DirectionalLight(0xffffff, Math.PI); keyLight.position.set(-6, 14, 8); scene.add(keyLight, keyLight.target);
    meta = await retry(() => fetch('assets/scout/scout_anims.json').then(r => { if (!r.ok) throw new Error('anims ' + r.status); return r.json(); }));
    const touch = isTouch = matchMedia('(pointer: coarse)').matches;
    // phones: the light mesh plus the clips-only file; the full model if either is missing
    const loader = new GLTFLoader(), full = 'assets/scout/scout.glb';
    if (touch) {
      const [lod, clips] = await Promise.all([retry(() => loader.loadAsync('assets/scout/scout_lod1.glb')).catch(() => null), retry(() => loader.loadAsync('assets/scout/scout_clips.glb')).catch(() => null)]);
      if (lod && !lod.animations.length && clips) lod.animations = clips.animations;
      gltfSrc = lod && lod.animations.length ? lod : await retry(() => loader.loadAsync(full));
    } else gltfSrc = await retry(() => loader.loadAsync(full));
    players.H = makePlayer('H'); players.O = makePlayer('O');
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 10), new THREE.MeshBasicMaterial({ color: 0xe2f55a })); scene.add(ball);
    ballDeco = decorateBall(THREE, ball); // the ball owns its hue, with a 1.5 px dark ring (STYLE.md 3.1)
    ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })); ballShadow.rotation.x = -Math.PI / 2; scene.add(ballShadow);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(30 * 3), 3));
    trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xdef55a, transparent: true, opacity: 0.35 })); scene.add(trail);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(80 * 3), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(80 * 3), 3));
    parts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })); scene.add(parts);
    R.ready = true;
  } catch (e) { R.failed = true; R.error = String(e && e.message || e); console.warn('3D renderer unavailable, using 2D:', e); }
};

// ---- per-frame ----
function setClip(pl, name, time, fade) {
  // blend toward one clip; the clip time is set directly (strokes are timed by the sim, not by the clock)
  for (const [n, act] of Object.entries(pl.acts)) {
    const target = n === name ? 1 : 0; pl.w[n] = (pl.w[n] ?? 0) + (target - (pl.w[n] ?? 0)) * fade;
    act.setEffectiveWeight(pl.w[n]); if (n === name) act.time = Math.min(time, act.getClip().duration - 1e-3);
  }
  pl.cur = name;
}
// the stroke clip, chosen from the plan when the swing starts (the same rules as sim strokeOf) and kept through the follow-through
function clipFor(P, sw) {
  if (sw.serve) return 'serve';
  const pl = P.plan, kind = sw.kind, fore = pl ? pl.fore : true, z = pl ? pl.cz : 1, lobDrop = kind === 'lob' || kind === 'drop';
  if (pl && z >= C.hit.smashZ && (pl.volley || z >= 2.3) && !lobDrop) return 'smash';
  if (pl && pl.volley && !lobDrop) return fore ? 'volley_fh' : 'volley_bh';
  if (!fore && kind === 'slice') return 'backhand_slice';
  return fore ? 'forehand' : 'backhand';
}
// the player's racquet from kit3d.js on the hand_R_prop socket (the prop-socket frame needs no offset); null = no racquet
function setRacquet(pl, id, strings) {
  const key = id ? id + ':' + (strings || 'poly') : ''; if (key === pl.racquetKey) return; pl.racquetKey = key;
  if (pl.racquet) { pl.racquet.parent.remove(pl.racquet); pl.racquet.userData.dispose(); pl.racquet = null; }
  if (!id || !pl.socket) return;
  pl.racquet = buildRacquet(THREE, id, { cfg: C.racquets[id], strings, lod: isTouch ? 'lo' : 'hi' }); pl.socket.add(pl.racquet);
}
function strokeState(pl, P, S, hz) {
  const sw = P.swing, A = P.anim;
  let t0 = null, dur = 0.3, name = null;
  if (sw && S.tick >= sw.tick) { t0 = sw.tick; dur = sw.dur; if (!pl.stroke || pl.stroke.tick !== sw.tick) pl.stroke = { tick: sw.tick, name: clipFor(P, sw) }; name = pl.stroke.name; }
  else if (A && S.tick - A.tick < (A.dur + 0.9) * hz) { t0 = A.tick; dur = A.dur; name = pl.stroke && pl.stroke.tick === A.tick ? pl.stroke.name : A.serve ? 'serve' : A.fore !== false ? 'forehand' : 'backhand'; }
  if (t0 == null) return null;
  if (!pl.acts[name]) name = name === 'serve' ? 'serve' : /bh|backhand/.test(name) ? 'backhand' : 'forehand'; // a model without the newer clips
  return { name, elapsed: (S.tick - t0) / hz, dur };
}
function updatePlayer(pl, P, S, st, ov, dt) {
  const G = st.G, hz = C.hz, now = st.now, vis = G.vis[pl.who] || {}, mood = G.vis.mood[pl.who], mt = mood ? (now - mood.t0) / 1000 : 9;
  const x = ov ? ov.x : P.x, y = ov ? ov.y : P.y, f = ov ? ov.f : P.f, vx = ov ? ov.vx : P.vx, vy = ov ? ov.vy : P.vy, sp = Math.hypot(vx, vy);
  pl.holder.position.copy(v3(x, y, 0)); pl.holder.rotation.set(0, f > 0 ? Math.PI : 0, 0);
  pl.shadow.position.set(x, 0.006, -y);
  // which clip
  const sk = ov ? null : strokeState(pl, P, S, hz); let name = 'idle', time = (now / 1000) % 2, contact = null;
  if (sk && pl.acts[sk.name]) {
    const cm = meta.clips[sk.name], tc = cm.contact_time ?? (cm.contact || 20) / meta.fps;
    time = sk.elapsed < sk.dur ? (sk.elapsed / sk.dur) * tc : tc + (sk.elapsed - sk.dur); name = sk.name;
    if (Math.abs(time - tc) < 0.25 && S.ball) contact = v3(S.ball.x, S.ball.y, S.ball.z);
  } else if ((now - (vis.hopT || -1e9)) < 600 && pl.acts.split_step) { name = 'split_step'; time = (now - vis.hopT) / 1000; }
  else if (S.phase === 'play' || S.phase === 'toss' || (S.phase === 'ready' && S.server !== pl.who)) { name = pl.acts.ready ? 'ready' : 'idle'; time = (now / 1000) % (pl.acts[name] ? pl.acts[name].getClip().duration : 2); }
  else time = (now / 1000) % (pl.acts.idle ? pl.acts.idle.getClip().duration : 2);
  pl.rt.restore(name); // the rig skips the first frame of a new clip by itself
  setClip(pl, name, time, name === pl.cur ? 0.35 : 0.25);
  pl.mixer.update(0);
  // a running bob and waddle on top (the model has no run clip yet)
  if (sp > 0.6 && !sk) { vis.ph3 = (vis.ph3 || 0) + sp * dt * 2.6; pl.holder.position.y += Math.abs(Math.sin(vis.ph3)) * 0.05 * Math.min(1, sp / 4); pl.holder.rotation.z = Math.sin(vis.ph3) * 0.07 * Math.min(1, sp / 4); }
  // dive: on the floor
  if (!ov && S.tick < P.downUntil && S.tick > P.diveUntil && P.diveUntil >= 0) { const s = P.diveDir === 'a' ? -1 : 1; pl.holder.rotation.z = s * f * 1.35; pl.holder.position.y = 0.25; }
  // celebrate hops, dejected head
  if (mood && mood.v > 0 && mt < 1.3) pl.holder.position.y += Math.abs(Math.sin(mt * 10)) * 0.12;
  const look = S.ball && !ov ? v3(S.ball.x, S.ball.y, Math.max(0.3, S.ball.z)) : null;
  if (mood && mood.v < 0 && mt < 1.6 && look) look.set(x, 0, -y - f * 1.2);
  pl.rt.apply(dt, { clip: sk ? name : null, time, contactTarget: contact, lookTarget: look, warp: !!contact && !R.noWarp, look: !!look && !sk && !R.noLook, springs: true });
  // face: focus in play, happy or sad after a point, blink now and then
  if (pl.face && pl.face.morphTargetDictionary) {
    const d = pl.face.morphTargetDictionary, inf = pl.face.morphTargetInfluences, set = (k, v) => { if (d[k] != null) inf[d[k]] += (v - inf[d[k]]) * 0.25; };
    const won = mood && mood.v > 0 && mt < 1.8, lost = mood && mood.v < 0 && mt < 1.8, focus = !won && !lost && (S.phase === 'play' || S.phase === 'toss');
    set('happy', won ? 1 : 0); set('mouth_smile', won ? 1 : 0); set('sad', lost ? 1 : 0); set('mouth_frown', lost ? 0.8 : 0); set('focus', focus ? 0.7 : 0);
    pl.blinkT -= dt; if (pl.blinkT < -0.12) pl.blinkT = 2 + Math.random() * 3; if (d.blink != null) inf[d.blink] = pl.blinkT < 0 ? 1 : 0;
  }
}
R.stats = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, venue: venue && venue.info() });
R.debug = () => ({ H: players.H && { cur: players.H.cur, w: players.H.w }, O: players.O && { cur: players.O.cur, w: players.O.w } });

R.render = st => {
  if (!R.ready) return;
  const { S, G, W, H, cam, dt, now, walk } = st;
  adaptQuality(dt);
  const cv = renderer.domElement, dpr = pixelRatio;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); }
  const key = st.surface; if (key !== worldKey) { buildWorld(key); worldKey = key; }
  // kit: each player's racquet and strings, and the venue's ball (the practice ball for drills and the machine)
  const opp = G.practice ? null : C.opponents[G.cur.opp];
  setRacquet(players.H, G.sel.racquet, G.sel.strings); setRacquet(players.O, opp && !opp.machine ? opp.racquet : null, opp && opp.strings);
  const bk = ballFor(key, G.practice ? 'practice' : 'match'); if (bk !== ballKey) { ballKey = bk; if (ball.material.map) ball.material.map.dispose(); ball.material.dispose(); ball.material = ballMaterial(THREE, bk); }
  camera.fov = cam.fov; camera.aspect = W / H; camera.up.copy(v3(cam.up[0], cam.up[1], cam.up[2])); camera.position.copy(v3(...cam.p)); camera.lookAt(v3(...cam.t)); camera.updateProjectionMatrix();
  venue.update(dt, { G, S, now, score: st.score, W, H, camera }); // net, scoreboard, marks, crowd, ends, stand hiding
  updatePlayer(players.H, S.pl.H, S, st, walk && walk.H, dt); updatePlayer(players.O, S.pl.O, S, st, walk && walk.O, dt);
  const B = S.ball, showBall = !!B && !walk;
  ball.visible = ballShadow.visible = showBall;
  if (showBall) { ball.position.copy(v3(B.x, B.y, B.z)); spinBall(ball, B, dt); const sq = G.vis.squash && now - G.vis.squash < 70; ball.scale.set(sq ? 1.35 : 1, sq ? 0.6 : 1, sq ? 1.35 : 1);
    ballShadow.position.set(B.x, 0.007, -B.y); const s = 1 + Math.min(1.2, B.z * 0.3); ballShadow.scale.set(s, s, s); ballShadow.material.opacity = Math.max(0.12, 0.4 - B.z * 0.08); }
  const tp = trail.geometry.attributes.position, T = G.trail.slice(-30); for (let i = 0; i < 30; i++) { const q = T[Math.max(0, T.length - 30 + i)] || T[0] || [0, 0, -9]; tp.setXYZ(i, q[0], q[2], -q[1]); } tp.needsUpdate = true; trail.visible = showBall && T.length > 2;
  const pp = parts.geometry.attributes.position, pc = parts.geometry.attributes.color, Q = G.vis.parts; let n = 0;
  for (const q of Q) { if (n >= 80) break; pp.setXYZ(n, q.x, q.z, -q.y); const c = q.col.split(',').map(v => +v / 255); pc.setXYZ(n, c[0], c[1], c[2]); n++; }
  parts.geometry.setDrawRange(0, n); pp.needsUpdate = pc.needsUpdate = true;
  ballDeco.setResolution(W * dpr, H * dpr); if (showBall) ball.scale.multiplyScalar(Math.sqrt(ballMinSize(ball, camera, H))); // a soft boost: a far ball stays visible (with its dark ring) but still grows as it comes closer; the full 6 px minimum made it look bigger far away
  renderer.render(scene, camera);
};
