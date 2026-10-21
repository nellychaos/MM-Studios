// Scout Smash: the three.js renderer. It draws the world (court, stadium, players, ball, effects); the 2D canvas on top
// keeps the HUD, guides and rings. Both use the same camera, so the overlays line up. The sim never sees this file.
// Coordinates: the sim is x across, y along the court (Scout at y < 0), z up. three.js is y up, so sim (x, y, z) -> (x, z, -y).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ScoutRuntime } from './assets/scout/runtime/scout_rig.js';

const R = { ready: false, failed: false, error: null };
window.SmashR3 = R;
const v3 = (x, y, z) => new THREE.Vector3(x, z, -y);
// Scout is modelled at 1.64 m to the ear tips with short limbs; the sim uses human contact heights (forehand 0.95 m,
// serve 2.75 m). At 1.45x the clips meet the sim within the rig's warp limit (forehand 1.02 m, serve 2.40 m + warp).
const SCOUT_SCALE = 1.45;
const OUTLINE = 0x3a1a0a, SHADE = 0.62, RIM = 0xffd2b0, BANDS_AT = 0.0;
let renderer, scene, camera, C, K, meta, gltfSrc;
let world = null, worldKey = '', props = null, stands = [], net = null, ball, ballShadow, trail, parts, marks = [], scoreTex = null, scoreKey = null;
const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }; // fixed scatter for the crowd
// a flat quad from four corners in sim coordinates (x across, y along, z up)
function quad(a, b, c, d, mat) { const g = new THREE.BufferGeometry(), P = [a, b, c, d].map(q => v3(q[0], q[1], q[2]));
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flatMap(p => [p.x, p.y, p.z])), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
  return new THREE.Mesh(g, mat); }
const players = {};
const gradient = (() => { const t = new THREE.DataTexture(new Uint8Array([Math.round(SHADE * 255), 255]), 2, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();

// ---- materials: two-band toon with a rim on the shade side, and an inverted-hull outline (as in the art viewer) ----
function toonFrom(map) {
  if (map) { map.magFilter = map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true; }
  const m = new THREE.MeshToonMaterial({ map, gradientMap: gradient });
  m.onBeforeCompile = sh => {
    sh.uniforms.uRim = { value: new THREE.Color(RIM) };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition); float facing = abs(dot(normal, vd)); outgoingLight = mix(outgoingLight, uRim, step(facing, 0.3) * 0.35); }\n#include <opaque_fragment>`);
  };
  return m;
}
const hullMat = new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide });
hullMat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.009;'); };
const flat = c => new THREE.MeshBasicMaterial({ color: c });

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
    if (o.name.startsWith('prop_bat') || o.parent && o.parent.name === 'prop_bat') { o.visible = false; continue; }
    let map = o.material.map; if (who === 'O' && map && !o.name.startsWith('prop_')) map = recolour(map, '#d9cfc4', '#efe6dc');
    o.material = toonFrom(map);
    const h = o.clone(); h.material = hullMat; h.frustumCulled = false; o.parent.add(h);
  }
  const holder = new THREE.Group(); holder.add(root); holder.scale.setScalar(SCOUT_SCALE); scene.add(holder);
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const a of gltfSrc.animations) { const act = mixer.clipAction(a); act.play(); act.setEffectiveWeight(0); act.paused = true; acts[a.name] = act; }
  const rt = new ScoutRuntime(THREE, root, meta);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42 * SCOUT_SCALE, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.006; scene.add(shadow);
  return { who, holder, root, mixer, acts, rt, face, shadow, w: {}, blinkT: 0, cur: 'idle' };
}

// ---- the court and stadium (rebuilt when the surface changes; the stadium turns with the ends) ----
function boardTexture(text, bg, fg) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d');
  c.fillStyle = bg; c.fillRect(0, 0, 512, 128); c.fillStyle = fg; c.font = '700 52px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  let fs = 52; while (c.measureText(text).width > 470 && fs > 20) { fs -= 2; c.font = `700 ${fs}px Inter, system-ui, sans-serif`; } c.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildWorld(sf) {
  if (world) scene.remove(world);
  world = new THREE.Group(); scene.add(world);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 80), flat(sf.surround)); ground.rotation.x = -Math.PI / 2; world.add(ground);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(2 * K.WD + 0.1, 2 * K.L + 0.1), flat(sf.court)); court.rotation.x = -Math.PI / 2; court.position.y = 0.002; world.add(court);
  const lineMat = flat(sf.line), L = K.L, W = K.W, WD = K.WD, sv = K.svc;
  const line = (x0, y0, x1, y1, w) => { const len = Math.hypot(x1 - x0, y1 - y0), m = new THREE.Mesh(new THREE.PlaneGeometry(len, w), lineMat); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(y1 - y0, x1 - x0); const c = v3((x0 + x1) / 2, (y0 + y1) / 2, 0.004); m.position.copy(c); world.add(m); };
  for (const s of [-1, 1]) { line(-WD, s * L, WD, s * L, 0.1); line(s * WD, -L, s * WD, L, 0.05); line(s * W, -L, s * W, L, 0.05); line(-W, s * sv, W, s * sv, 0.05); line(0, s * L, 0, s * (L - 0.1), 0.05); }
  line(0, -sv, 0, sv, 0.05);
  // net: a mesh that can wobble, a white tape, posts and singles sticks
  const N = 40, P = 6.4, pos = new Float32Array((N + 1) * 2 * 3), idx = [];
  for (let i = 0; i <= N; i++) { const x = -P + 2 * P * i / N, h = Math.abs(x) > K.stickX ? K.postH : K.netH + (K.postH - K.netH) * Math.abs(x) / K.stickX; pos.set([x, 0, 0], i * 6); pos.set([x, h, 0], i * 6 + 3); if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ng.setIndex(idx);
  const netMesh = new THREE.Mesh(ng, new THREE.MeshBasicMaterial({ color: 0x141210, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  const tg = new THREE.BufferGeometry(); const tpos = new Float32Array((N + 1) * 3); tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3));
  const tape = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xf4f1e8 }));
  world.add(netMesh, tape); net = { mesh: netMesh, tape, base: pos.slice(), N };
  for (const x of [-P, P, -K.stickX, K.stickX]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, K.postH, 8), flat(0xd8d2c8)); post.position.set(x, K.postH / 2, 0); world.add(post); }
  // stadium (one group so it can turn 180 degrees at a change of ends)
  props = new THREE.Group(); world.add(props);
  const fx = K.fenceX, fy = K.fenceY, wallMat = flat(0x3b302a);
  const crowdCols = [0xc9b8a6, 0x8f7f73, 0xd9634a, 0xe6d9c6, 0x5a6f8f, 0xb88b5a, 0xf2ebe8, 0x7a9a6a];
  // each stand is its own group with its own crowd, so the stand behind the camera can be hidden (see hideStands)
  const dot = new THREE.SphereGeometry(0.16, 6, 4), cm = new THREE.MeshBasicMaterial(), mtx = new THREE.Matrix4(), col = new THREE.Color();
  stands = [];
  const stand = (axis, sign, front, n) => { const g = new THREE.Group(), crowd = new THREE.InstancedMesh(dot, cm, n); crowd.count = 0; g.add(crowd); props.add(g); stands.push({ g, axis, sign, front }); return g; };
  const addDot = (g, x, y, z) => { const crowd = g.children[0], ci = crowd.count; if (ci >= crowd.instanceMatrix.count) return; mtx.makeTranslation(x, z, -y); crowd.setMatrixAt(ci, mtx); crowd.setColorAt(ci, col.setHex(crowdCols[ci % 8])); crowd.count++; };
  for (const s of [-1, 1]) {
    const x0 = s * (fx + 0.2), x1 = s * (fx + 8);
    const g = stand('x', s, fx, 260), xa = x0 + s * 0.4; g.add(quad([xa, -17, 1.1], [xa, 17, 1.1], [x1, 17, 6.6], [x1, -17, 6.6], new THREE.MeshBasicMaterial({ color: 0x2a2420, side: THREE.DoubleSide })));
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.0, 34), wallMat); wall.position.set(x0, 0.5, 0); g.add(wall);
    for (let i = 0; i < 260; i++) { const u = rnd(i + (s > 0 ? 1000 : 2000)), y = -16 + rnd(i * 7 + (s > 0 ? 3000 : 4000)) * 32; addDot(g, x0 + s * (0.7 + u * 7), y, 1.3 + u * 5.1); }
  }
  for (const e of [-1, 1]) {
    const y0 = e * (fy + 0.1), y1 = e * (fy + 7);
    const g = stand('y', e, fy, 160), ya = y0 + e * 0.4; g.add(quad([-16, ya, 1.1], [16, ya, 1.1], [16, y1, 6.2], [-16, y1, 6.2], new THREE.MeshBasicMaterial({ color: 0x2a2420, side: THREE.DoubleSide })));
    for (let i = 0; i < 160; i++) { const u = rnd(i + (e > 0 ? 5000 : 6000)), x = -15 + rnd(i * 7 + (e > 0 ? 7000 : 8000)) * 30; addDot(g, x, y0 + e * (0.7 + u * 6.1), 1.3 + u * 4.7); }
    const BOARDS = ['SCOUT SMASH', 'EARS UP', 'SWEET SPOT', 'FOLLOW THE RABBIT', 'DAILY TIEBREAK', 'MM STUDIOS'];
    for (let i = 0; i < 6; i++) { const bg = e > 0 ? (i % 2 ? '#FF5408' : '#d9480a') : (i % 2 ? '#3a2a1e' : '#2a1d14'), fg = e > 0 ? '#F2EBE8' : '#FF5408';
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.95), new THREE.MeshBasicMaterial({ map: boardTexture(BOARDS[(i + (e > 0 ? 0 : 3)) % 6], bg, fg) }));
      b.position.set(-7.5 + i * 3, 0.475, -y0); b.rotation.y = e > 0 ? 0 : Math.PI; g.add(b); }
    if (e > 0) { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 360; scoreTex = new THREE.CanvasTexture(cv); scoreTex.colorSpace = THREE.SRGBColorSpace;
      const sb = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.8), new THREE.MeshBasicMaterial({ map: scoreTex })); sb.position.set(0, 8.0, -(e * (fy + 3.5))); g.add(sb); scoreKey = null; }
  }
  for (const { g } of stands) { const crowd = g.children[0]; crowd.instanceMatrix.needsUpdate = true; if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true; }
  // umpire's chair
  const ux = K.WD + 1.3, chair = new THREE.Group(); chair.position.set(ux, 0, 0); props.add(chair);
  for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), flat(0x6f6660)); leg.position.set(a * 0.8, 0.95, b * 0.8); chair.add(leg); }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), flat(0x4a403a)); seat.position.y = 1.9; chair.add(seat);
  const ump = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.45, 4, 10), toonFrom(null)); ump.material.color = new THREE.Color(0x9b948e); ump.position.y = 2.35; chair.add(ump);
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.3, 3, 6), ump.material); ear.position.set(0, 2.95, s * 0.09); ear.rotation.x = s * 0.25; chair.add(ear); }
  // clay marks pool
  marks = []; for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 14), new THREE.MeshBasicMaterial({ color: 0x78401f, transparent: true, opacity: 0.5, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; world.add(m); marks.push(m); }
}

// ---- init ----
R.init = async (canvas, cfg) => {
  try {
    C = cfg; K = C.court;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x15161c);
    scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x15161c, 60, 110);
    camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    const key = new THREE.DirectionalLight(0xffffff, Math.PI); key.position.set(-6, 14, 8); scene.add(key);
    meta = await fetch('assets/scout/scout_anims.json').then(r => r.json());
    const touch = matchMedia('(pointer: coarse)').matches;
    // phones: the light mesh plus the clips-only file; the full model if either is missing
    const loader = new GLTFLoader(), full = 'assets/scout/scout.glb';
    if (touch) {
      const [lod, clips] = await Promise.all([loader.loadAsync('assets/scout/scout_lod1.glb').catch(() => null), loader.loadAsync('assets/scout/scout_clips.glb').catch(() => null)]);
      if (lod && !lod.animations.length && clips) lod.animations = clips.animations;
      gltfSrc = lod && lod.animations.length ? lod : await loader.loadAsync(full);
    } else gltfSrc = await loader.loadAsync(full);
    players.H = makePlayer('H'); players.O = makePlayer('O');
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 10), new THREE.MeshBasicMaterial({ color: 0xe2f55a })); scene.add(ball);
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
function strokeState(P, S, hz) {
  const sw = P.swing, A = P.anim;
  let t0 = null, dur = 0.3, serve = false, fore = true;
  if (sw && S.tick >= sw.tick) { t0 = sw.tick; dur = sw.dur; serve = !!sw.serve; fore = P.plan ? P.plan.fore : true; }
  else if (A && S.tick - A.tick < (A.dur + 0.9) * hz) { t0 = A.tick; dur = A.dur; serve = !!A.serve; fore = A.fore !== false; }
  if (t0 == null) return null;
  return { name: serve ? 'serve' : fore ? 'forehand' : 'backhand', elapsed: (S.tick - t0) / hz, dur };
}
function updatePlayer(pl, P, S, st, ov, dt) {
  const G = st.G, hz = C.hz, now = st.now, vis = G.vis[pl.who] || {}, mood = G.vis.mood[pl.who], mt = mood ? (now - mood.t0) / 1000 : 9;
  const x = ov ? ov.x : P.x, y = ov ? ov.y : P.y, f = ov ? ov.f : P.f, vx = ov ? ov.vx : P.vx, vy = ov ? ov.vy : P.vy, sp = Math.hypot(vx, vy);
  pl.holder.position.copy(v3(x, y, 0)); pl.holder.rotation.set(0, f > 0 ? Math.PI : 0, 0);
  pl.shadow.position.set(x, 0.006, -y);
  // which clip
  const sk = ov ? null : strokeState(P, S, hz); let name = 'idle', time = (now / 1000) % 2, contact = null;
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
function updateNet(G, now) {
  const W0 = G.vis.net, tn = W0 ? (now - W0.t0) / 1000 : 9, p = net.mesh.geometry.attributes.position, tp = net.tape.geometry.attributes.position;
  for (let i = 0; i <= net.N; i++) {
    const x = net.base[i * 6], h = net.base[i * 6 + 4], d = W0 && tn < 1.2 ? W0.amp * W0.dir * Math.exp(-((x - W0.x0) ** 2) / 1.5) * Math.exp(-tn * 4) * Math.sin(tn * 30) : 0;
    p.setZ(i * 2 + 1, -d); tp.setXYZ(i, x, h, -d);
  }
  p.needsUpdate = true; tp.needsUpdate = true;
}
function updateScoreboard(st) {
  if (!scoreTex) return; const k = st.score || ''; if (k === scoreKey) return; scoreKey = k;
  const c = scoreTex.image.getContext('2d'); c.fillStyle = '#0A0805'; c.fillRect(0, 0, 1024, 360); c.fillStyle = '#FF5408'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '700 84px Inter, system-ui, sans-serif'; c.fillText(k || 'SCOUT SMASH', 512, 180); scoreTex.needsUpdate = true;
}

// a stand the camera sits in or behind is hidden, as a TV camera in the stands never shows the seats under it
function hideStands(p, ends) {
  const ph = ends ? -1 : 1, cx = p[0] * ph, cy = p[1] * ph; // the camera in the props frame (props turn 180 degrees with the ends)
  for (const s of stands) s.g.visible = (s.axis === 'x' ? cx : cy) * s.sign < s.front - 0.3;
}
R.debug = () => ({ H: players.H && { cur: players.H.cur, w: players.H.w }, O: players.O && { cur: players.O.cur, w: players.O.w } });

R.render = st => {
  if (!R.ready) return;
  const { S, G, W, H, cam, dt, now, walk } = st;
  const cv = renderer.domElement, dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) renderer.setSize(W, H, false);
  const key = st.surface; if (key !== worldKey) { buildWorld(C.surfaces[key]); worldKey = key; }
  props.rotation.y = G.ends ? Math.PI : 0;
  hideStands(cam.p, G.ends);
  camera.fov = cam.fov; camera.aspect = W / H; camera.up.copy(v3(cam.up[0], cam.up[1], cam.up[2])); camera.position.copy(v3(...cam.p)); camera.lookAt(v3(...cam.t)); camera.updateProjectionMatrix();
  updateNet(G, now); updateScoreboard(st);
  updatePlayer(players.H, S.pl.H, S, st, walk && walk.H, dt); updatePlayer(players.O, S.pl.O, S, st, walk && walk.O, dt);
  const B = S.ball, showBall = !!B && !walk;
  ball.visible = ballShadow.visible = showBall;
  if (showBall) { ball.position.copy(v3(B.x, B.y, B.z)); const sq = G.vis.squash && now - G.vis.squash < 70; ball.scale.set(sq ? 1.35 : 1, sq ? 0.6 : 1, sq ? 1.35 : 1);
    ballShadow.position.set(B.x, 0.007, -B.y); const s = 1 + Math.min(1.2, B.z * 0.3); ballShadow.scale.set(s, s, s); ballShadow.material.opacity = Math.max(0.12, 0.4 - B.z * 0.08); }
  const tp = trail.geometry.attributes.position, T = G.trail.slice(-30); for (let i = 0; i < 30; i++) { const q = T[Math.max(0, T.length - 30 + i)] || T[0] || [0, 0, -9]; tp.setXYZ(i, q[0], q[2], -q[1]); } tp.needsUpdate = true; trail.visible = showBall && T.length > 2;
  const pp = parts.geometry.attributes.position, pc = parts.geometry.attributes.color, Q = G.vis.parts; let n = 0;
  for (const q of Q) { if (n >= 80) break; pp.setXYZ(n, q.x, q.z, -q.y); const c = q.col.split(',').map(v => +v / 255); pc.setXYZ(n, c[0], c[1], c[2]); n++; }
  parts.geometry.setDrawRange(0, n); pp.needsUpdate = pc.needsUpdate = true;
  marks.forEach((m, i) => { const k = G.vis.marks[i]; m.visible = !!k; if (k) { m.position.set(k.x, 0.005, -k.y); m.scale.set(0.1, 0.045, 1); m.rotation.z = k.ang; } });
  renderer.render(scene, camera);
};
