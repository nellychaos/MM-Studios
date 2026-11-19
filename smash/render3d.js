// Scout Smash: the three.js renderer. It draws the world (court, stadium, players, ball, effects); the 2D canvas on top
// keeps the HUD, guides and rings. Both use the same camera, so the overlays line up. The sim never sees this file.
// Coordinates: the sim is x across, y along the court (Scout at y < 0), z up. three.js is y up, so sim (x, y, z) -> (x, z, -y).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../core/vendor/meshopt_decoder.module.js'; // the packed clip file (tools/clips_pack.mjs)
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ScoutRuntime } from './assets/scout/runtime/scout_rig.js';
import { buildVenue, decorateBall, ballMinSize } from './venue3d.js';
import { buildRacquet, ballFor, ballMaterial, spinBall, racquetHeroCanvas } from './kit3d.js';
import { buildCastItem, castBuild } from './cast3d.js';
import { scoutLook } from '../core/scout-look.js';
import { Q } from './quality.js'; // the effect switches per device tier (smash-polish)

const R = { ready: false, failed: false, error: null };
const BALL_FLOOR_PX = 4; // the least the ball is ever drawn across on screen (px); BALL.minPx (6) is the soft floor's aim
window.SmashR3 = R;
window.SmashKit = { racquetHeroCanvas }; // the kit menu picture (game.js draws it when the 3D renderer is loaded)
const v3 = (x, y, z) => new THREE.Vector3(x, z, -y);
// Scout is modelled at 1.64 m to the ear tips with short limbs; the sim uses human contact heights (forehand 0.95 m,
// serve 2.75 m). At 1.45x the clips meet the sim within the rig's warp limit (forehand 1.02 m, serve 2.40 m + warp).
const SCOUT_SCALE = 1.45;
let renderer, scene, camera, keyLight, C, K, meta, gltfSrc;
let xrayMeshes = []; // the ball's x-ray shells (init)
// the ball and its ring draw after the x-ray shells (the transparent pass, renderOrder 12 and 13) so the shells never see the ball's depth
function ballLate() { if (!ball) return; ball.material.transparent = true; ball.renderOrder = 12; const o = ball.getObjectByName('ball_outline'); if (o) { o.material.transparent = true; o.renderOrder = 13; } }
// is a player between the camera and the ball? The segment camera to ball against each player's upright capsule (0.1 to 1.75 m, r 0.38)
const _xa = new THREE.Vector3(), _xb = new THREE.Vector3();
function playerBlocks(cam, b) {
  for (const pl of [players.H, players.O]) { if (!pl || !pl.holder) continue; const h = pl.holder.position;
    _xa.copy(cam); _xb.copy(b).sub(cam); const L = _xb.length(); if (L < 1e-3) continue; _xb.divideScalar(L);
    // the closest approach of the sight line to the capsule's axis, by a few samples along the line (cheap and enough at this size)
    for (let i = 1; i < 24; i++) { const t = L * i / 24, x = _xa.x + _xb.x * t, y = _xa.y + _xb.y * t, z = _xa.z + _xb.z * t;
      if (L - t < 0.15) break; if (y > 0.1 && y < 1.75 && Math.hypot(x - h.x, z - h.z) < 0.38) return true; } }
  return false;
}
let phaseRing = null, venue = null, worldKey = '', ballKey = '', isTouch = false, ball, ballDeco, ballShadow, trail, parts;
const players = {};
// phones: a weak signal can drop a download, so each file gets three tries with a pause between them
const retry = async (fn, tries = 3) => { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i >= tries - 1) throw e; await new Promise(r => setTimeout(r, 1200 * (i + 1))); } } };
// adaptive resolution: the pixel ratio steps down when the frame rate drops below about 45 fps and back up when it is smooth
const LITE = !!(window.MMStudiosInfra && window.MMStudiosInfra.lite); // a weak device (core/mm-studios-infra.js): pixel ratio 1, no antialiasing
const maxPR = () => Math.min(LITE ? 1 : 2, devicePixelRatio || 1);
// shaders link before they are needed, hidden effects too, in parallel (core/mm-studios-infra.js warm): once Scout is in, and on each court
const warm = () => window.MMStudiosInfra && window.MMStudiosInfra.warm(renderer, scene, camera).then(ms => { R.warmMs = ms; });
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
// ---- materials: the Scout look (core/scout-look.js, shared with Sixes and Swing): a two-band toon with a rim on the shade side, and an
// inverted-hull outline. The defaults are the Smash values (shade 0.62, rim #ffd2b0, outline #3a1a0a at 0.009 m), so the shader text and the
// program keys are the same as before. crease: the body mesh carries a float _outline attribute (0 in armpits, between the legs and at the
// ear roots, 1 elsewhere); it scales the rim and the outline push-out, which removes the slivers in the creases. Props have no such attribute.
const LOOK = scoutLook(THREE);
const toonFrom = (map, crease = false) => LOOK.toon(map, crease); // a new material each call: an opponent's fur map is swapped per material (setLook)
const [hullMat, hullMatCrease] = LOOK.hull;

// recolour the palette texture for an opponent: the orange fur and the inner-ear swatches take the opponent's `look` (config.js)
function recolour(tex, fur, inner) {
  const img = tex.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const c2 = cv.getContext('2d'); c2.drawImage(img, 0, 0); const d = c2.getImageData(0, 0, cv.width, cv.height), a = d.data;
  const F = new THREE.Color(fur), I = new THREE.Color(inner);
  for (let i = 0; i < a.length; i += 4) { const r = a[i], g = a[i + 1], b = a[i + 2]; if (r > 180 && g < 170 && b < 120) { const tgt = g > 110 ? I : F; a[i] = tgt.r * 255; a[i + 1] = tgt.g * 255; a[i + 2] = tgt.b * 255; } }
  c2.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.flipY = tex.flipY; return t;
}

function makePlayer(who) {
  const root = SkeletonUtils.clone(gltfSrc.scene), meshes = [], fur = []; let face = null, body = null;
  root.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.frustumCulled = false;
    if (o.name.startsWith('Scout_Face')) { const m = o.material; face = o; o.material = new THREE.MeshBasicMaterial({ map: m.map, transparent: m.transparent, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); continue; }
    if (/^prop_(bat|racquet)/.test(o.name) || o.parent && /^prop_(bat|racquet)/.test(o.parent.name)) { o.visible = false; continue; } // the kit racquet (kit3d.js) replaces prop_racquet
    if (o.isSkinnedMesh && o.name.startsWith('Scout_Body')) body = o;
    const map = o.material.map, crease = !!o.geometry.attributes._outline; o.material = toonFrom(map, crease);
    if (who === 'O' && map && !o.name.startsWith('prop_')) fur.push({ m: o.material, map });
    const h = o.clone(); h.material = crease ? hullMatCrease : hullMat; h.frustumCulled = false; o.parent.add(h);
  }
  const holder = new THREE.Group(); holder.add(root); holder.scale.setScalar(SCOUT_SCALE); scene.add(holder);
  const mixer = new THREE.AnimationMixer(root), acts = {};
  for (const a of gltfSrc.animations) { const act = mixer.clipAction(a); act.play(); act.setEffectiveWeight(0); act.paused = true; acts[a.name] = act; }
  const rt = new ScoutRuntime(THREE, root, meta);
  // the round shadow under the player: the whole shadow before smash-polish; with the sun shadows (Q.shadows) a small soft contact shade at the feet
  const shadow = Q.shadows ? new THREE.Mesh(new THREE.CircleGeometry(0.3 * SCOUT_SCALE, 28), contactMat()) : new THREE.Mesh(new THREE.CircleGeometry(0.42 * SCOUT_SCALE, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.006; scene.add(shadow);
  return { who, holder, root, mixer, acts, rt, face, shadow, w: {}, blinkT: 0, cur: 'idle', socket: root.getObjectByName('hand_R_prop'), racquet: null, racquetKey: null,
    fur, looks: new Map(), lookKey: null, body, cast: null, castKey: null, item: null, mv: { yaw: null, cyc: 0, gait: 'walk', prevSp: 0, act: null } };
}
// the opponent's fur and inner ears (config.js opponents[id].look); each look is made once and kept
function setLook(pl, look) {
  const key = look ? look.fur + look.inner : ''; if (key === pl.lookKey || !pl.fur.length) return; pl.lookKey = key;
  for (const f of pl.fur) {
    let t = f.map; if (look) { const k = key + f.map.uuid; t = pl.looks.get(k); if (!t) { t = toonTex(recolour(f.map, look.fur, look.inner)); pl.looks.set(k, t); } }
    f.m.map = t;
  }
}
// the opponent as a character (config.js opponents[id].cast, smash/CAST.md): the signature item from cast3d.js on their own skeleton
// (the same toon material and outline hull as the body; 2 draw calls), and their reactions after a point
// A walk-on item (cast.walkOn: Roger's cardigan, Naomi's headphones) is a second build of the item with the walk-on merged in, shown
// instead of the item at the walk-on (setWalkOn), so the opponent stays at 2 draw calls. hand -1: a left-hander, drawn mirrored (updatePlayer)
function setCast(pl, id, cast, hand) {
  pl.mirror = hand < 0;
  const key = cast ? id : ''; if (key === pl.castKey) return; pl.castKey = key; pl.cast = cast || null;
  for (const k of ['item', 'itemWalk']) if (pl[k]) { pl[k].userData.dispose(); pl[k] = null; }
  const [bw, bh] = cast ? castBuild(id) : [1, 1]; pl.holder.scale.set(SCOUT_SCALE * bw, SCOUT_SCALE * bh, SCOUT_SCALE * bw); // their build (cast3d.js CAST_BUILDS)
  if (!cast || !pl.body) return;
  const opts = { toon: map => toonFrom(map), hull: hullMat, lod: isTouch ? 'lo' : 'hi' };
  if (cast.item) pl.item = buildCastItem(THREE, cast.item, pl.body, opts);
  if (cast.walkOn) pl.itemWalk = buildCastItem(THREE, cast.item ? Object.assign({}, cast.item, { with: [...(cast.item.with || []), cast.walkOn] }) : cast.walkOn, pl.body, opts);
  for (const it of [pl.item, pl.itemWalk]) if (it) pl.body.parent.add(it);
  setWalkOn(pl, false);
}
function setWalkOn(pl, on) {
  if (!pl.itemWalk) return; pl.itemWalk.visible = on; if (pl.item) pl.item.visible = !on;
}
// Rafa Nadill's shorts tug (a cast reaction with tug): the free paw to the back of the shorts and a short pull, twice. w = the weight
// at t s into the reaction. Root (bind) space: the back of the shorts on the free side, as far as the short arm reaches, is about (0.25, 0.5, -0.17)
const TUG = { at: [0.15, 0.8], len: 0.5, ramp: 0.14, target: [0.25, 0.5, -0.17], pull: [0.03, -0.03, -0.05] };
function tugPose(pl, t) {
  let w = 0, pull = 0;
  for (const a of TUG.at) { const u = t - a; if (u < 0 || u > TUG.len) continue; w = Math.min(1, u / TUG.ramp, (TUG.len - u) / TUG.ramp); pull = smooth(0.25, 0.6, u / TUG.len) - smooth(0.7, 1, u / TUG.len); }
  if (w <= 0) return;
  const B = pl.rt.bones, tl = new THREE.Vector3(...TUG.target).addScaledVector(new THREE.Vector3(...TUG.pull), Math.max(0, pull));
  pl.root.updateMatrixWorld(true);
  const tgt = pl.root.localToWorld(tl), cur = B.handL.getWorldPosition(new THREE.Vector3()), pole = new THREE.Vector3(1, 0, -0.6).transformDirection(pl.root.matrixWorld);
  pl.rt.solveTwoBone(B.upperArmL, B.lowerArmL, B.handL, cur.lerp(tgt, w), pole);
}
// Scout's locker (smash/progress.js scoutKit, PROGRESSION.md): the souvenirs he wears in his own colours, and his celebration.
// Looks only. sk = { key, items: [cast3d specs], win: { clip, rate, reps, face } or null }; built again only when the key changes
function setScout(pl, sk) {
  const key = sk ? sk.key : ''; if (key === pl.castKey) return; pl.castKey = key; pl.cast = sk && sk.win ? { win: sk.win } : null;
  (pl.items || []).forEach(i => i.userData.dispose()); pl.items = [];
  if (!sk || !pl.body) return;
  for (const spec of sk.items) { const it = buildCastItem(THREE, spec, pl.body, { toon: map => toonFrom(map), hull: hullMat, lod: isTouch ? 'lo' : 'hi' }); if (it) { pl.body.parent.add(it); pl.items.push(it); } }
}
// which reaction: after a point won, lost by their own error (out, net, fault) or lost to the other player's winner
const ERR = /out|net|fault|in, but/;
function reactionFor(pl, mood) {
  const err = ERR.test(mood.how), c = pl.cast || {}, r = mood.v > 0 ? c.win : err ? c.error : c.winner;
  return r && pl.acts[r.clip] ? r : { clip: mood.v > 0 ? 'celebrate' : err ? 'groan' : 'dejected' };
}
// a shout (cast reaction `shout`, for example Lleyton's "C'mon!"): a speech label above the head while the reaction plays.
// One sprite per player, its texture redrawn when the text changes; 1 draw call, only while it shows
function setShout(pl, sh) {
  if (!sh) { if (pl.shout) pl.shout.s.visible = false; return; }
  if (!pl.shout) {
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 112;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
    s.renderOrder = 10; s.frustumCulled = false; scene.add(s); pl.shout = { s, cv, text: null };
  }
  const S = pl.shout;
  if (S.text !== sh.text) {
    S.text = sh.text; let c = S.cv.getContext('2d'); c.font = '800 58px system-ui, sans-serif';
    // a longer line (John McBunroe's "You cannot be serious!") widens the label: a new canvas width needs a new texture
    const need = Math.max(320, Math.ceil((c.measureText(sh.text).width + 68) / 32) * 32);
    if (need !== S.cv.width) { S.cv.width = need; S.s.material.map.dispose(); S.s.material.map = new THREE.CanvasTexture(S.cv); c = S.cv.getContext('2d'); }
    const W = S.cv.width, H = S.cv.height; c.clearRect(0, 0, W, H);
    c.font = '800 58px system-ui, sans-serif'; const tw = Math.min(W - 24, c.measureText(sh.text).width + 44), x0 = (W - tw) / 2;
    c.fillStyle = '#fffaf2'; c.strokeStyle = '#3a1a0a'; c.lineWidth = 6; c.beginPath(); c.roundRect(x0, 8, tw, 74, 20); c.moveTo(W / 2 - 12, 80); c.lineTo(W / 2, 104); c.lineTo(W / 2 + 12, 80); c.fill(); c.stroke();
    c.fillStyle = '#fffaf2'; c.fillRect(W / 2 - 9, 76, 18, 8); c.fillStyle = '#3a1a0a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sh.text, W / 2, 47);
    S.s.material.map.needsUpdate = true;
  }
  const top = pl.root.getObjectByName('headTop') || pl.root, p = top.getWorldPosition(S.s.position), k = Math.min(1, sh.t / 0.12); // a quick pop
  p.y += 0.62; S.s.scale.set(0.95 * k * S.cv.width / 320, 0.333 * k, 1); S.s.visible = sh.t < (sh.text.length > 12 ? 2.2 : 1.3); // a long line stays up long enough to read
}
const reactLen = (pl, r) => clipDur(pl, r.clip) * (r.reps || 1) / (r.rate || 1);
const toonTex = t => { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };

// ---- the venue: court, net, stadium, crowd and sky come from venue3d.js (art/venues/STYLE.md); rebuilt when the surface changes.
// It also turns the stadium at the change of ends, hides the stand the camera sits in, and sets the fog, clear colour and key light.
function buildWorld(key) {
  if (venue) { scene.remove(venue.group); venue.dispose(); }
  venue = buildVenue(THREE, key, C, { scene, renderer, keyLight, q: Q, sky: new URLSearchParams(location.search).get('sky') || undefined });
  scene.add(venue.group);
}

// ---- init ----
R.init = async (canvas, cfg) => {
  try {
    C = cfg; K = C.court;
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !LITE, powerPreference: 'high-performance' });
    pixelRatio = maxPR(); renderer.setPixelRatio(pixelRatio); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x15161c);
    scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x15161c, 60, 110);
    camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    keyLight = new THREE.DirectionalLight(0xffffff, Math.PI); keyLight.position.set(-6, 14, 8); scene.add(keyLight, keyLight.target);
    meta = await retry(() => fetch('assets/scout/scout_anims.json').then(r => { if (!r.ok) throw new Error('anims ' + r.status); return r.json(); }));
    const touch = isTouch = matchMedia('(pointer: coarse)').matches;
    // a mesh-only LOD (lod0 on desktop, the lighter lod1 on phones) plus the Smash clip file; the full model if either is missing
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), full = 'assets/scout/scout.glb', mesh = touch ? 'assets/scout/scout_lod1.glb' : 'assets/scout/scout_lod0.glb';
    // the clips meshopt-packed (a tenth of the raw file after gzip, keys within 1 degree); the raw file if that fails
    const clipsFile = retry(() => loader.loadAsync('assets/scout/scout_clips.mo.glb'), 2).catch(() => retry(() => loader.loadAsync('assets/scout/scout_clips.glb')));
    const [lod, clips] = await Promise.all([retry(() => loader.loadAsync(mesh)).catch(() => null), clipsFile.catch(() => null)]);
    if (lod && !lod.animations.length && clips) lod.animations = clips.animations;
    gltfSrc = lod && lod.animations.length ? lod : await retry(() => loader.loadAsync(full));
    players.H = makePlayer('H'); players.O = makePlayer('O');
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 10), new THREE.MeshBasicMaterial({ color: 0xe2f55a })); scene.add(ball); R.ballMesh = ball; /* debug: the camera QA reads its drawn size (tools/mechanics/smash/camqa.mjs) */
    ballDeco = decorateBall(THREE, ball); // the ball owns its hue, with a 1.5 px dark ring (STYLE.md 3.1)
    // x-ray: where Scout (or anything) stands between the camera and the ball, a see-through ball with a dark rim shows
    // through, so a ball is never hidden in the last moments before a swing. Drawn only where it is behind something.
    // Only while a player stands between the camera and the ball (xrayOn, tested each frame): the depth test alone also passed behind
    // the ball's own surface (far away, the shells won over it and the ball read dark olive in clear view), the court near a bounce and
    // the see-through net. The shells draw before the ball, so they never test against the ball itself (Nelson: "the ball appears x-rayed")
    const xray = (color, opacity, scale, order) => { const m = new THREE.Mesh(ball.geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthFunc: THREE.GreaterDepth, side: scale > 1 ? THREE.BackSide : THREE.FrontSide }));
      m.scale.setScalar(scale); m.renderOrder = order; m.frustumCulled = false; m.visible = false; ball.add(m); return m; };
    xrayMeshes = [xray(0x1b2208, 0.55, 1.3, 10), xray(0xe6ff3a, 0.7, 1.0, 11)]; ballLate();
    // Scout's phase ring (blue POSITION, orange FOOTWORK) on the court: depth-tested, so Scout stands in front of it. Not colour alone
    // (smash/ACCESSIBILITY.md): a cream edge keeps it 3:1 on every court, FOOTWORK adds four marks, the high-contrast HUD adds a dark rim
    const flat = (geo, color, opacity, order) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = order; return m; };
    phaseRing = new THREE.Group(); phaseRing.visible = false; scene.add(phaseRing);
    const pr = phaseRing.userData;
    pr.rim = flat(new THREE.RingGeometry(0.42, 0.68, 48), 0x0a0805, 0.9, 1); pr.edge = flat(new THREE.RingGeometry(0.47, 0.63, 48), 0xf2ebe8, 0.95, 2); pr.band = flat(new THREE.RingGeometry(0.5, 0.6, 48), 0x6cc4ff, 0.95, 3);
    pr.marks = new THREE.Group();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, g = new THREE.Group(); g.add(flat(new THREE.PlaneGeometry(0.24, 0.11), 0xf2ebe8, 0.95, 2), flat(new THREE.PlaneGeometry(0.2, 0.06), 0xff5408, 1, 3));
      g.position.set(Math.cos(a) * 0.74, 0, Math.sin(a) * 0.74); g.rotation.y = -a; pr.marks.add(g); }
    phaseRing.add(pr.rim, pr.edge, pr.band, pr.marks);
    ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })); ballShadow.rotation.x = -Math.PI / 2; scene.add(ballShadow);
    trail = makeTrail(); scene.add(trail);
    parts = makePuffs(); scene.add(parts);
    R.ready = true; warm();
  } catch (e) { R.failed = true; R.error = String(e && e.message || e); console.warn('3D renderer unavailable, using 2D:', e); }
};

// ---- the players' sun shadows (smash-polish, Q.shadows): each frame the two players' silhouettes are drawn from the sun into one small
// texture (the left half for Scout, the right half for the opponent, each through its own small camera round the player), and the court
// shader (venue3d.js pshadow) darkens the ground where a silhouette falls. The shape is the real one: the racquet, the ears, a dive.
// Two draw calls or so per player (body, racquet, item), counted in the frame's draw calls (R.stats, tools/perf.mjs).
let shRT = null, shMat = null; const shCam = [0, 1].map(() => new THREE.OrthographicCamera(-1.9, 1.9, 1.9, -1.9, 0.5, 40)), _sun = new THREE.Vector3(), _ctr = new THREE.Vector3(), _clr = new THREE.Color(), _upY = new THREE.Vector3(0, 1, 0), _upZ = new THREE.Vector3(0, 0, 1);
const SH_LAYER = 3;
function contactMat() { // a soft round shade: dark in the middle, nothing at the rim
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.5, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); return new THREE.MeshBasicMaterial({ map: t, color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
}
function shSmall(o) {   // a part under 9 cm (world radius): its shadow is under a texel or two, so it is left out of the pass
  if (o.userData.shR == null) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.userData.shR = o.geometry.boundingSphere.radius; }
  return o.userData.shR * o.matrixWorld.getMaxScaleOnAxis() < 0.09;
}
function shadowPass() {
  const ps = venue && venue.pshadow; if (!Q.shadows || !ps) return 0;
  if (!shRT) { shRT = new THREE.WebGLRenderTarget(Q.shadowRes * 2, Q.shadowRes, { depthBuffer: true }); shRT.texture.minFilter = shRT.texture.magFilter = THREE.LinearFilter; shRT.texture.generateMipmaps = false;
    shMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }); for (const c of shCam) c.layers.set(SH_LAYER); }
  ps.tex.value = shRT.texture;
  _sun.copy(keyLight.position).normalize(); // the venue turns the key light with the stadium at a change of ends
  const up = Math.abs(_sun.y) > 0.97 ? _upZ : _upY;
  ['H', 'O'].forEach((w, i) => { const pl = players[w], c = shCam[i]; if (!pl) return;
    _ctr.copy(pl.holder.position); _ctr.y += 1.15; c.position.copy(_ctr).addScaledVector(_sun, 15); c.up.copy(up); c.lookAt(_ctr); c.updateMatrixWorld(); c.updateProjectionMatrix();
    (i ? ps.m1 : ps.m0).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); });
  const bg = scene.background, fog = scene.fog, ov = scene.overrideMaterial, oldRT = renderer.getRenderTarget(); renderer.getClearColor(_clr); const oldA = renderer.getClearAlpha();
  scene.background = null; scene.fog = null; scene.overrideMaterial = shMat; renderer.setClearColor(0xffffff, 1);
  let calls = 0; const R2 = Q.shadowRes;
  // the target's own viewport and scissor (setRenderTarget reads them), so each half clears and draws only itself
  // each half draws only its own player: the skinned body is never frustum culled, so a shared layer would draw both bodies in both
  // halves. Small parts (the face, a headband) and the outline shells (BackSide) cast nothing worth a draw call.
  for (let i = 0; i < 2; i++) { ['H', 'O'].forEach((w, j) => { const pl = players[w]; if (pl) pl.holder.traverse(o => { if (!o.isMesh) return; const m = o.material;
      if (j !== i || !o.visible || !m || m.side === THREE.BackSide || m.transparent || /^Scout_Face/.test(o.name) || shSmall(o)) o.layers.disable(SH_LAYER); else o.layers.enable(SH_LAYER); }); });
    shRT.viewport.set(i * R2, 0, R2, R2); shRT.scissor.set(i * R2, 0, R2, R2); shRT.scissorTest = true; renderer.setRenderTarget(shRT); renderer.render(scene, shCam[i]); calls += renderer.info.render.calls; }
  shRT.scissorTest = false; shRT.viewport.set(0, 0, R2 * 2, R2); shRT.scissor.set(0, 0, R2 * 2, R2);
  renderer.setRenderTarget(oldRT); renderer.setClearColor(_clr, oldA); scene.background = bg; scene.fog = fog; scene.overrideMaterial = ov;
  return calls;
}

// ---- the swing arc (smash-polish, Q.swingArc): a pale sweep that the racquet head leaves in a fast swing, for both players in one mesh
// (one draw call, and none when no one swings). Each frame the head's tip and the bottom of its string bed are sampled; while the tip
// moves faster than ARC.v m/s the samples build the sweep, then it shrinks from its tail. Looks only: the sim times the strokes.
const ARC = { n: 9, v: 7.5 }, _a0 = new THREE.Vector3(), _a1 = new THREE.Vector3();
let arcMesh = null;
function makeArc() {
  const n = ARC.n, g = new THREE.BufferGeometry(), V = 2 * n * 2, idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(V), 1));
  for (let p = 0; p < 2; p++) for (let i = 0; i < n - 1; i++) { const a = p * n * 2 + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(1.0, 0.99, 0.95, vA);\n#include <colorspace_fragment>\n}' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; return mesh;
}
function updateArcs(dt) {
  if (!Q.swingArc) return; if (!arcMesh) { arcMesh = makeArc(); scene.add(arcMesh); }
  const P = arcMesh.geometry.attributes.position, A = arcMesh.geometry.attributes.aA, n = ARC.n; let any = false;
  ['H', 'O'].forEach((w, p) => { const pl = players[w], rq = pl && pl.racquet, mesh = rq && rq.getObjectByName('racquet'); const S = pl ? (pl.arc || (pl.arc = [])) : [];
    if (mesh && mesh.visible && pl.holder.visible) {
      if (!mesh.userData.arcY) { mesh.geometry.computeBoundingBox(); const top = mesh.geometry.boundingBox.max.y; mesh.userData.arcY = [top - 0.012, top - 0.26]; }
      mesh.updateWorldMatrix(true, false); const [yt, yb] = mesh.userData.arcY;
      _a0.set(0, yt, 0).applyMatrix4(mesh.matrixWorld); _a1.set(0, yb, 0).applyMatrix4(mesh.matrixWorld);
      const last = pl.arcLast, v = last && dt > 0 ? last.distanceTo(_a0) / dt : 0; pl.arcLast = (last || new THREE.Vector3()).copy(_a0);
      if (v > ARC.v && v < 80) { S.push([_a0.clone(), _a1.clone()]); if (S.length > n) S.shift(); } else if (S.length) S.shift();
    } else S.length = 0;
    const k = S.length; if (k > 1) any = true;
    for (let i = 0; i < n; i++) { const j = Math.max(0, i - (n - k)), q = S[j], b = p * n * 2 + i * 2, f = k > 1 && i >= n - k ? j / (k - 1) : 0;
      if (q) { P.setXYZ(b, q[0].x, q[0].y, q[0].z); P.setXYZ(b + 1, q[1].x, q[1].y, q[1].z); } else { P.setXYZ(b, 0, -9, 0); P.setXYZ(b + 1, 0, -9, 0); }
      A.setX(b, f * f * 0.42); A.setX(b + 1, f * f * 0.08); } }); // brightest at the tip edge and at the newest sample
  arcMesh.visible = any; if (any) P.needsUpdate = A.needsUpdate = true;
}

// ---- the ball's trail and the bounce puffs (smash-polish; quality switches in quality.js: Q.trail, Q.puffs)
// The trail: a ribbon that faces the camera, as wide as most of the ball at the head and tapering to nothing at the tail, fading as it
// goes. Never under 2.5 px wide at the head, so a far ball's trail still reads. Q.trail off: the old 1 px line.
const TRAIL_N = 30;
function makeTrail() {
  const g = new THREE.BufferGeometry();
  if (!Q.trail) { g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xdef55a, transparent: true, opacity: 0.35 })); l.frustumCulled = false; return l; }
  const n = TRAIL_N + 1, idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(0xe6ff3a) }, uE: { value: new THREE.Color(0xfffbe6) } },
    vertexShader: 'attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC, uE; varying float vA; void main() { gl_FragColor = vec4(mix(uC, uE, 0.35 * (1.0 - vA)), vA * vA * 0.55);\n#include <colorspace_fragment>\n}' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 11; return mesh;
}
const _t0 = new THREE.Vector3(), _t1 = new THREE.Vector3(), _tc = new THREE.Vector3(), _ts = new THREE.Vector3(), _pts = [];
function updateTrail(T, head, viewH) {
  if (!Q.trail) { const tp = trail.geometry.attributes.position, L = T.slice(-TRAIL_N); for (let i = 0; i < TRAIL_N; i++) { const q = L[Math.max(0, L.length - TRAIL_N + i)] || L[0] || [0, 0, -9]; tp.setXYZ(i, q[0], q[2], -q[1]); } tp.needsUpdate = true; trail.visible = !!head && L.length > 2; return; }
  const L = T.slice(-TRAIL_N); trail.visible = !!head && L.length > 2; if (!trail.visible) return;
  _pts.length = 0; for (const q of L) _pts.push(v3(q[0], q[1], q[2])); _pts.push(head.clone()); // the ribbon ends at the drawn ball
  const n = TRAIL_N + 1, P = trail.geometry.attributes.position, A = trail.geometry.attributes.aA, k = _pts.length, px = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, viewH);
  for (let i = 0; i < n; i++) {
    const j = Math.max(0, i - (n - k)), p = _pts[j], f = i < n - k ? 0 : j / Math.max(1, k - 1); // f: 0 at the tail (and the unused head of the buffer), 1 at the ball
    _t0.copy(_pts[Math.min(k - 1, j + 1)]).sub(_pts[Math.max(0, j - 1)]); if (_t0.lengthSq() < 1e-8) _t0.set(1, 0, 0);
    _tc.copy(camera.position).sub(p); const d = _tc.length(); _ts.crossVectors(_t0, _tc); if (_ts.lengthSq() < 1e-10) _ts.set(0, 1, 0); _ts.normalize();
    const w = Math.max(0.034, 1.25 * px * d) * f; _t1.copy(p).addScaledVector(_ts, w); P.setXYZ(i * 2, _t1.x, _t1.y, _t1.z); _t1.copy(p).addScaledVector(_ts, -w); P.setXYZ(i * 2 + 1, _t1.x, _t1.y, _t1.z);
    A.setX(i * 2, f); A.setX(i * 2 + 1, f);
  }
  P.needsUpdate = A.needsUpdate = true;
}
// the bounce puffs: round soft points (a radial fade, not squares), each with its own size and a fade over its life. Q.puffs off: the old square points
const PUFF_N = 120;
function makePuffs() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFF_N * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PUFF_N * 3), 3));
  if (!Q.puffs) { const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })); p.frustumCulled = false; return p; }
  g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(PUFF_N), 1)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(PUFF_N), 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexColors: true, uniforms: { uH: { value: 800 } },
    vertexShader: 'attribute float aS, aA; uniform float uH; varying vec3 vC; varying float vA; void main() { vC = color; vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, aS * projectionMatrix[1][1] * uH * 0.5 / -mv.z); }',
    fragmentShader: 'varying vec3 vC; varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vC, vA * (1.0 - r) * (1.0 - r));\n#include <colorspace_fragment>\n}' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; return p;
}
const _pc = {};
function updatePuffs(list, viewH) {
  const g = parts.geometry, pp = g.attributes.position, pc = g.attributes.color; let n = 0;
  for (const q of list) { if (n >= PUFF_N) break; pp.setXYZ(n, q.x, q.z, -q.y); const c = _pc[q.col] || (_pc[q.col] = q.col.split(',').map(v => +v / 255)); pc.setXYZ(n, c[0], c[1], c[2]);
    if (Q.puffs) { const life = Math.max(0, q.life / q.max); g.attributes.aS.setX(n, (q.r || 0.04) * 2 * (q.grow ? 1 + (1 - life) * q.grow : 1)); g.attributes.aA.setX(n, (q.a ?? 0.85) * Math.min(1, life * 2.2)); }
    n++; }
  g.setDrawRange(0, n); pp.needsUpdate = pc.needsUpdate = true; if (Q.puffs) { g.attributes.aS.needsUpdate = g.attributes.aA.needsUpdate = true; parts.material.uniforms.uH.value = viewH * pixelRatio; }
}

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
  const low = pl && z < LOW_Z; // a low ball: the low clips meet it at 0.46 / 0.48 m drawn, the standard ones at 1.0 m
  return fore ? (low ? 'forehand_low' : 'forehand') : (low ? 'backhand_low' : 'backhand');
}
// the player's racquet from kit3d.js on the hand_R_prop socket (the prop-socket frame needs no offset); null = no racquet
function setRacquet(pl, id, strings) {
  const key = id ? id + ':' + (strings || 'poly') : ''; if (key === pl.racquetKey) return; pl.racquetKey = key;
  if (pl.racquet) { pl.racquet.parent.remove(pl.racquet); pl.racquet.userData.dispose(); pl.racquet = null; }
  if (!id || !pl.socket) return;
  pl.racquet = buildRacquet(THREE, id, { cfg: C.racquets[id], strings, lod: isTouch ? 'lo' : 'hi' }); pl.socket.add(pl.racquet);
}
// the tick the sim meets the ball for this stroke: the real contact once it has happened (kept with the stroke, with the contact
// point), before that the best estimate (the toss for a serve, the plan's crossing tick for Scout, the AI's own timed swing).
// The clip's contact frame is put on this tick, not on the swing's ideal moment, so an early or late swing still meets the ball on screen.
function contactOf(pl, P, S, t0, sw) {
  const st = pl.stroke, hz = C.hz;
  if (st && st.tick === t0) {
    if (st.hit == null && S.lastHitter === P.who && S.lastHitTick >= t0 && !(P.swing && P.swing.tick === t0)) {
      st.hit = S.lastHitTick; const B = S.ball, k = (S.tick - S.lastHitTick) / hz; // the ball has flown on since the contact: step back to it
      st.at = B ? { x: B.x - B.vx * k, y: B.y - B.vy * k, z: B.z - B.vz * k } : null;
    }
    if (st.hit != null) return { tick: st.hit, at: st.at };
  }
  const keep = est => { if (st && st.tick === t0 && est) st.est = est; return est || (st && st.tick === t0 && st.est) || null; }; // a missed swing keeps its last estimate (no jump)
  if (!sw) return keep(null);
  if (sw.serve) { if (S.phase !== 'toss' || !S.ball) return keep(null); const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g;
    return keep({ tick: S.tick + Math.round(t * hz), at: { x: B.x, y: B.y, z: s.contactZ } }); }
  const pl0 = P.plan; if (!pl0) return keep(null);
  const tick = sw.ai ? sw.tick + Math.round(sw.dur * hz) - Math.round((sw.ai.err || 0) * hz) : pl0.tick;
  return keep({ tick, at: { x: pl0.cx, y: pl0.cy, z: pl0.cz } });
}
function strokeState(pl, P, S, hz) {
  const sw = P.swing, A = P.anim;
  let t0 = null, dur = 0.3, name = null;
  if (sw && S.tick >= sw.tick) { t0 = sw.tick; dur = sw.dur; if (!pl.stroke || pl.stroke.tick !== sw.tick) pl.stroke = { tick: sw.tick, name: clipFor(P, sw) }; name = pl.stroke.name; }
  else if (A && S.tick - A.tick < (A.dur + 0.9) * hz) { t0 = A.tick; dur = A.dur; name = pl.stroke && pl.stroke.tick === A.tick ? pl.stroke.name : A.serve ? 'serve' : A.fore !== false ? 'forehand' : 'backhand'; }
  if (t0 == null) return null;
  if (!pl.acts[name]) name = name === 'serve' ? 'serve' : /bh|backhand/.test(name) ? 'backhand' : 'forehand'; // a model without the newer clips
  const ct = contactOf(pl, P, S, t0, sw && S.tick >= sw.tick ? sw : null);
  const toContact = ct ? Math.min(1.6 * dur, Math.max(0.6 * dur, (ct.tick - t0) / hz)) : dur; // the clip runs at most 1.6x slower or faster than planned
  return { name, elapsed: (S.tick - t0) / hz, dur, toContact, at: ct && ct.at, t0 };
}
// ---- movement (art/scout/RIGGING.md section 4). The movement clips run in place and the sim moves the root.
// walk, run and sprint by ground speed: each cycle stores its ground `speed` at 1.0x, so the rate is the sim speed over
// speed x SCOUT_SCALE and the feet do not slide. Moving backwards at a walking pace plays the walk in reverse, facing the net.
const MOVE_SP = 0.35, BACK_SP = 2.2, BACKPEDAL_SP = 3.5; // moving back facing the net: the walk reversed up to BACK_SP; with the backpedal clip up to BACKPEDAL_SP (beyond, he turns and runs: a deep lob)
const SHUFFLE = { maxSp: 3.0, side: 0.75 };                // side shuffle: below 3 m/s, when at least 75 percent of the motion is sideways to the net
const LOW_Z = 0.74;                                       // contact below this: forehand_low / backhand_low (halfway between the clips' contact heights)
const REACH_FREE = 0.05, REACH_STEP = 0.7;                // contact: the arm warp takes the first 0.05 m sideways; the body steps the rest (up to 0.7 m)
const SLIDE = { dec: 7, sp: 1.5, hold: 0.3 };            // clay: the venue's slide-mark rule (venue3d.js footprints); the clip holds before the fall
const TURN = { dec: 9, sp: 4.0, brake: 0.2, ground: 0.333, rate: 2.4 }; // run_turn: a hard stop from a sprint plays the braking steps (to `brake`); the lunge and the hop-turn play only if the run reverses
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const headingOf = (vx, vy) => Math.atan2(vx, -vy);
const YAW = { tau: 0.12, w: 14, max: 9, acc: 60 }; // the facing: the velocity's low-pass (s), the turn spring (rad/s), its top rate (rad/s) and top change of rate (rad/s2)       // the holder yaw that faces the sim direction (vx, vy); the model faces +Z
const clipDur = (pl, n) => pl.acts[n] ? pl.acts[n].getClip().duration : 1;
// a looping clip's keys run from frame 1 (t = 1/30) to its last frame, which repeats frame 1 (scout_anims.json time_note), so the
// real cycle is [1/30, duration]. Played from 0 the clip holds frame 1 for 1/30 s every cycle and the feet stop while the body moves on
const loopT0 = () => 1 / (meta.fps || 30), loopLen = (pl, n) => clipDur(pl, n) - loopT0(), loopAt = (pl, n, c) => loopT0() + c * loopLen(pl, n);
// the gait for a speed: walk, run (a jog), stride, sprint. The switch points are the geometric means of the clips' own drawn speeds (0.64,
// 1.33, 3.04, 4.94 m/s), so no clip plays at more than about 1.5x its pace (the jog ran to 2.7 m/s, 2x: the legs in fast forward); 0.15 of
// hysteresis either way, so it does not flicker. Without the stride clip the old run / sprint split (2.7) applies
const GAITS = ['walk', 'run', 'stride', 'sprint'], GAIT_UP = [0.95, 2.0, 3.9], GAIT_HYS = 0.15;
function gaitFor(cur, sp, hasStride) {
  if (!hasStride) { if (cur === 'sprint') return sp > 2.3 ? 'sprint' : sp > 0.9 ? 'run' : 'walk'; if (cur === 'run' || cur === 'stride') return sp > 2.7 ? 'sprint' : sp > 0.8 ? 'run' : 'walk'; return sp > 2.7 ? 'sprint' : sp > 1.0 ? 'run' : 'walk'; }
  let i = Math.max(0, GAITS.indexOf(cur)); while (i < 3 && sp > GAIT_UP[i] + GAIT_HYS) i++; while (i > 0 && sp < GAIT_UP[i - 1] - GAIT_HYS) i--; return GAITS[i];
}
// the clip for a gait: the tennis carries (the racquet held in front) where the Scout session made them
const gaitClip = (pl, g) => (g === 'run' && pl.acts.run_carry ? 'run_carry' : g === 'sprint' && pl.acts.sprint_carry ? 'sprint_carry' : g);
// the sim dive (P.diveUntil, P.downUntil, P.diveDir): dive_L or dive_R from the dive start, so the clip's contact (0.40 s) lands at
// the end of the dive and its get-up near P.downUntil. It wins over the dive's own block swing; a new stroke after the dive wins over it.
function diveState(pl, P, S, sk, sp) {
  if (!(P.diveUntil >= 0)) return null;
  const hz = C.hz, t0 = P.diveUntil - Math.round(C.foot.dive.dur * hz), t = (S.tick - t0) / hz, m = pl.mv;
  if (t < 0) return null;
  if (m.diveT0 !== t0) { // which side, once per dive: the key's direction, else where the ball is (dive_L is Scout's left)
    const dx = P.diveDir === 'a' ? -1 : P.diveDir === 'd' ? 1 : (S.ball ? S.ball.x : P.plan ? P.plan.px : P.x) - P.x;
    m.diveT0 = t0; m.diveName = dx * P.f > 0 ? 'dive_R' : 'dive_L';
  }
  const name = m.diveName; if (!pl.acts[name] || t >= clipDur(pl, name)) return null;
  if (S.tick >= P.downUntil && (sp > 0.8 || (sk && sk.t0 > P.downUntil))) return null;
  return { name, time: t };
}
// Between points (render only: the sim and ranked replays are untouched). The sim stops both players where the point ended and starts
// the next point with them on their marks. The drawn player lets the run die out, maybe reacts (rxPick), then goes back toward his
// baseline turned the way he goes, and on to his new mark once the next point is set up. The game gives about 3 s between points
// (deadS 2.2 + the pause), so it is a walk from near the baseline and a jog from the net (2.6 m/s at most: the run clip, never the sprint); a run once the toss is up, and anything
// still left when the serve is struck closes in 0.2 s (never a jump). His eyes leave the ball once it is past him or the point is over.
const WB = { stop: 8, settle: 0.35, pace: [0.9, 2.6], within: 2.0, ready: 1.2, catchUp: 6.0, glide: 0.2, accel: 4.0, homeX: 0.35, homeBack: [0, 1.2], far: 1.5 };
// the reaction after a point, picked once per point: often none (a lost point mostly gets none), never the same clip twice in a row,
// and the dejected slump rarely. A fixed sequence per player (render only), so a scripted check sees the same picks
function rxPick(pl, mood, S) {
  const m = pl.mv; if (m.rxFor === mood.t0) return m.rxPick;
  m.rxFor = mood.t0; m.rxN = (m.rxN || 0) + 1;
  const r = ((Math.sin(m.rxN * 12.9898 + (pl.who === 'H' ? 0 : 78.233)) * 43758.5453) % 1 + 1) % 1;
  const err = ERR.test(mood.how), c = pl.cast || {}, own = mood.v > 0 ? c.win : err ? c.error : c.winner, long = S.result && S.result.shots >= 8;
  const p = Math.max(mood.v > 0 ? (long ? 0.6 : 0.3) : err ? 0.35 : 0.25, own ? (c.always ? 1 : 0.5) : 0); // a cast reaction (Lleyton's "C'mon!") is who he is; Rafa's tug comes every point
  let pick = r < p ? reactionFor(pl, mood) : null;
  if (pick && pick.clip === 'dejected' && r > 0.12) pick = pl.acts.groan ? { clip: 'groan' } : null;
  if (pick && pick.clip === m.rxLast && !c.always) pick = null;
  m.rxLast = pick ? pick.clip : null; m.rxPick = pick; return pick;
}
// the first steps of a walk back can be a gesture clip (the Scout session's walkback_*: an in-place walk at the walk's speed with a
// fist pump, a head shake, a look at the strings, two bounces or a shrug), picked like the reactions: never the same twice in a row,
// a plain walk now and then, only when he walks (not a jog from the net) and not after a big reaction. The body moves at the clip's
// own walk speed while it plays (still until events.walk for the bounce), then the walk takes over
const WB_CLIPS = { won: ['walkback_fist', 'walkback_bounce', 'walkback_strings'], error: ['walkback_shake', 'walkback_strings', 'walkback_bounce'], winner: ['walkback_shrug', 'walkback_shake', 'walkback_strings'] };
function wbClipPick(pl, mood, rx) {
  const m = pl.mv; if (rx || !mood) return null;
  const L = WB_CLIPS[mood.v > 0 ? 'won' : ERR.test(mood.how) ? 'error' : 'winner'].filter(c => pl.acts[c] && c !== m.wbLast), n = (m.wbN = (m.wbN || 0) + 1);
  const r = ((Math.sin(n * 7.1373 + (pl.who === 'H' ? 3.1 : 41.7)) * 24634.6345) % 1 + 1) % 1, pick = L.length && r < 0.8 ? L[Math.floor(r / 0.8 * L.length)] : null;
  m.wbLast = pick; return pick;
}
function walkBack(pl, P, S, mood, now, wdt) {
  const m = pl.mv, fault = S.phase === 'between', dead = fault || S.phase === 'dead' || S.phase === 'over'; // a fault: the run dies out where he is, then on to the second serve's mark
  if (!dead && !(m.wb && /^(ready|toss|feedwait|play)$/.test(S.phase))) return (m.wb = null);
  if (dead && (!m.wb || m.wb.S !== S || m.wb.fault !== fault)) m.wb = { S, fault, t0: now, x: m.wb ? m.wb.x : P.x, y: m.wb ? m.wb.y : P.y, vx: P.vx, vy: P.vy, t: 0,
    home: fault ? { x: P.x, y: P.y } : { x: Math.max(-2, Math.min(2, P.x * WB.homeX)), y: -P.f * Math.max(C.court.L + WB.homeBack[0], Math.min(C.court.L + WB.homeBack[1], Math.abs(P.y))) } }; // near his baseline he keeps his depth
  const w = m.wb; w.t += wdt;
  const rx = dead && !fault && mood && mood.how !== 'let' && mood.t0 >= w.t0 - 1500 ? rxPick(pl, mood, S) : null; // this point's mood only
  if (dead && !w.going) { // the run dies out (8 m/s each second: on clay that is the slide), a beat, then the reaction if there is one
    const v = Math.hypot(w.vx, w.vy), nv = Math.max(0, v - WB.stop * wdt), len = rx ? reactLen(pl, rx) : 0;
    const reacting = rx && w.t < WB.settle + 1.2 + len && !(m.react === mood.t0 && now - m.reactAt >= len * 1000 + 150);
    if (v > 0.01 || w.t < WB.settle || reacting) { if (v > 0) { w.vx *= nv / v; w.vy *= nv / v; } w.x += w.vx * wdt; w.y += w.vy * wdt; return { x: w.x, y: w.y, vx: w.vx, vy: w.vy, rx, walk: false, d: 0 }; }
    w.going = true;
    if (!fault && w.v0 == null) { const hx = w.home.x - w.x, hy = w.home.y - w.y, c = Math.hypot(hx, hy) / WB.within < 1.2 ? wbClipPick(pl, mood, rx) : null, cm = c && meta.clips[c];
      w.v0 = 1; if (cm) w.clip = { name: c, t: 0, len: clipDur(pl, c), v: (cm.speed || 0) * SCOUT_SCALE, from: ((cm.events || {}).walk || { time: 0 }).time }; }
    if (w.clip) { const k = w.clip, hx = w.home.x - w.x, hy = w.home.y - w.y, d = Math.hypot(hx, hy), sp = k.t >= k.from && d > 0.05 ? k.v : 0, st = Math.min(d, sp * wdt);
      k.t += wdt; if (d > 1e-6) { w.vx = hx / d * sp; w.vy = hy / d * sp; w.x += hx / d * st; w.y += hy / d * st; } else w.vx = w.vy = 0;
      if (k.t >= k.len) { w.clip = null; w.leg = null; } // the walk takes over at the pace for what is left
      else return { x: w.x, y: w.y, vx: w.vx, vy: w.vy, rx, walk: true, d, clip: k.name, clipT: k.t, hd: headingOf(hx, hy) }; }
  }
  const to = dead ? w.home : P, dx = to.x - w.x, dy = to.y - w.y, d = Math.hypot(dx, dy);
  if (d < 0.05) { if (!dead) return (m.wb = null); w.vx = w.vy = 0; return { x: w.x, y: w.y, vx: 0, vy: 0, rx, walk: true, d }; }
  if (w.leg !== to) { w.leg = to; w.pace = Math.min(WB.pace[1], Math.max(WB.pace[0], d / (dead ? WB.within : WB.ready))); }
  const goal = S.phase === 'play' ? Math.max(WB.catchUp, d / WB.glide) : S.phase === 'toss' ? Math.max(w.pace, WB.catchUp) : w.pace;
  const v = Math.hypot(w.vx, w.vy), tv = S.phase === 'play' ? goal : Math.min(goal, d * 2), nv = S.phase === 'play' || v >= tv ? tv : Math.min(tv, v + WB.accel * wdt), s = Math.min(d, nv * wdt);
  w.vx = dx / d * nv; w.vy = dy / d * nv; w.x += dx / d * s; w.y += dy / d * s;
  return { x: w.x, y: w.y, vx: w.vx, vy: w.vy, rx, walk: true, d };
}
// The racquet held while he moves (Nelson: "every step the racquet wags erratically, rather than looking like it's smoothly held"). The
// gait clips swing both arms (they are shared with the cricket fielders), so the racquet turned at 500 to 1000 deg/s against the body.
// The tennis clips (run_carry, sprint_carry, backpedal, the shuffles) hold it themselves; the hold is for walk and stride (and run /
// sprint on an older clip file without the carries).
// While a gait clip plays, the arm bones take the ready stance's arms (its first key): the racquet arm fully, the other 80 percent,
// and the spine and chest 40 percent of the way (their twist each step turned the held racquet too), faded in and out at 8 per second. Strokes, dives, reactions and walk-back gestures keep their own arms
// the ball in the server's paw before the toss: it was drawn at the sim's hand point, 0.3 m beside the paw (mechanics-2). The paw nearer
// that point holds it (the toss hand); from the toss on the drawn ball goes from his paw into the toss's flight over its first 0.15 s
const _paw = new THREE.Vector3(), _paw2 = new THREE.Vector3();
function inPaw(S, p) { if ((S.phase !== 'ready' && S.phase !== 'toss') || !S.server) return; const pl = players[S.server]; if (!pl || !pl.root) return;
  const a = pl.root.getObjectByName('handEndL') || pl.root.getObjectByName('handL'), b = pl.root.getObjectByName('handEndR') || pl.root.getObjectByName('handR'); if (!a || !b) return;
  a.getWorldPosition(_paw); b.getWorldPosition(_paw2); const paw = _paw.distanceToSquared(p) <= _paw2.distanceToSquared(p) ? _paw : _paw2;
  const k = S.phase === 'ready' ? 1 : 1 - Math.min(1, Math.max(0, (S.tick - (S.tossTick ?? S.tick)) / (0.15 * C.hz))); if (k > 0) p.lerp(paw, k); }
const ARM_R = ['shoulderR', 'upperArmR', 'lowerArmR', 'lowerArmTwistR', 'handR'], ARM_L = ['shoulderL', 'upperArmL', 'lowerArmL', 'lowerArmTwistL', 'handL'], TORSO = ['spine', 'chest'], ARM_W = { R: 1, L: 0.8, torso: 0.4, rate: 8, strokeRate: 30 };
function holdArms(pl, on, dt, stroke) {
  const m = pl.mv; m.armW = (m.armW || 0) + ((on ? 1 : 0) - (m.armW || 0)) * Math.min(1, (stroke ? ARM_W.strokeRate : ARM_W.rate) * dt); if (m.armW < 0.01) return; // a stroke takes its arms back fast: a few percent of the held arm left at contact moved the racquet off the ball (the serve's gap 0.05 -> 0.20 m)
  if (!pl.armPose) { const clip = pl.acts.ready && pl.acts.ready.getClip(); pl.armPose = {};
    if (clip) for (const tr of clip.tracks) { const [b, prop] = tr.name.split('.'); if (prop === 'quaternion' && (ARM_R.includes(b) || ARM_L.includes(b) || TORSO.includes(b))) pl.armPose[b] = new THREE.Quaternion().fromArray(tr.values, 0); } }
  for (const [list, w] of [[TORSO, ARM_W.torso], [ARM_R, ARM_W.R], [ARM_L, ARM_W.L]]) for (const n of list) { const b = pl.root.getObjectByName(n), q = pl.armPose[n]; if (b && q) b.quaternion.slerp(q, w * m.armW); }
}
// clay marks (venue3d.js draws them): a print where a foot comes down while the player moves (the toe below 5 cm after it was above 7.5),
// at the middle of the foot and turned the way it points; and one streak per slide, growing from where it began to where he is.
// From the drawn feet, so the prints follow the steps (the walk back between points too), never one a frame
const STEP = { down: 0.05, up: 0.075, moving: 0.25 }, _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3(); let markId = 0;
function clayMarks(pl, G, sp, name) {
  const vis = G.vis, B = pl.rt && pl.rt.bones, fs = pl.fs = pl.fs || { L: { down: true }, R: { down: true } }; if (!B) return;
  if (!vis.steps) vis.steps = [];
  const sliding = name === 'slide';
  for (const f of ['L', 'R']) { const toe = B['toe' + f], ft = B['foot' + f], s = fs[f]; if (!toe || !ft) continue; const tp = toe.getWorldPosition(_s1);
    if (!s.down && tp.y < STEP.down) { s.down = true;
      if (sp > STEP.moving && !sliding) { const fp = ft.getWorldPosition(_s2); vis.steps.push({ id: ++markId, x: (tp.x + fp.x) / 2, y: -(tp.z + fp.z) / 2, ang: Math.atan2(tp.x - fp.x, tp.z - fp.z) }); if (vis.steps.length > 300) vis.steps.splice(0, 100); } }
    else if (s.down && tp.y > STEP.up) s.down = false; }
  const h = pl.holder.position;
  if (sliding) { if (!pl.slideMark || pl.slideMark.done) pl.slideMark = vis.slide = { id: ++markId, x0: h.x, y0: -h.z, x1: h.x, y1: -h.z }; else { pl.slideMark.x1 = h.x; pl.slideMark.y1 = -h.z; } }
  else if (pl.slideMark) pl.slideMark.done = true;
}
function updatePlayer(pl, P, S, st, ov, dt) {
  const G = st.G, hz = C.hz, now = st.now, vis = G.vis[pl.who] || {}, mood = G.vis.mood[pl.who], mt = mood ? (now - mood.t0) / 1000 : 9, m = pl.mv;
  // movement runs on sim time (slow motion and pause stop the feet too); the walk round the net at the change of ends on real time
  const dts = ov ? dt : Math.max(0, Math.min(0.1, (S.tick - (m.tick ?? S.tick)) / hz)); m.tick = S.tick;
  if (ov && !m.ovOff) { const w = m.wb; m.ovOff = { dx: w ? w.x - ov.x : 0, dy: w ? w.y - ov.y : 0, t0: now }; m.wb = null; } else if (!ov) m.ovOff = null; // the change of ends walks from where he stood
  const wb = ov ? null : walkBack(pl, P, S, mood, now, S.phase === 'over' ? (G.paused && !G.attract ? 0 : dt) : dts), ok = ov ? 1 - smooth(0, 600, now - m.ovOff.t0) : 0;
  const x = ov ? ov.x + m.ovOff.dx * ok : wb ? wb.x : P.x, y = ov ? ov.y + m.ovOff.dy * ok : wb ? wb.y : P.y, f = ov ? ov.f : P.f, vx = ov ? ov.vx : wb ? wb.vx : P.vx, vy = ov ? ov.vy : wb ? wb.vy : P.vy, sp = Math.hypot(vx, vy);
  const far = !!(wb && wb.walk && wb.d > WB.far); // a long way back: walk turned the way he goes (no side shuffle, no backpedal)
  const dec = dts > 0.004 ? (m.prevSp - sp) / dts : 0, yawNet = f > 0 ? Math.PI : 0, hv = headingOf(vx, vy);
  // the facing of the walk and the runs follows the ground velocity over YAW.tau (sim s): at a walk the sim's velocity turns step to
  // step, and the facing turned 3.7 deg a frame at the median (p90 9.9) after it; the clip choices still read the velocity itself
  if (m.fvx == null || ov) { m.fvx = vx; m.fvy = vy; } else if (dts > 0) { const k = 1 - Math.exp(-dts / YAW.tau); m.fvx += (vx - m.fvx) * k; m.fvy += (vy - m.fvy) * k; }
  const hvF = headingOf(m.fvx, m.fvy);
  if (m.yaw == null) m.yaw = yawNet;
  pl.holder.position.copy(v3(x, y, 0));
  pl.shadow.position.set(x, 0.006, -y);
  if (Q.shadows) { const k = venue && venue.pshadow ? 1 : 1.45; pl.shadow.scale.setScalar(k); pl.shadow.material.opacity = k > 1 ? 0.46 : 0.32; }   // no sun (indoors, at night): a wider, darker contact shade grounds the player
  // which clip: a stroke, then the dive, then a reaction after the point, then a turn or a clay slide, then walk / run / sprint, then the ready loop
  let sk = ov ? null : strokeState(pl, P, S, hz); const dv = ov ? null : diveState(pl, P, S, sk, sp);
  if (sk && sk.elapsed > sk.dur + 0.3 && sp > 1.2) sk = null; // after contact and a short follow-through, the run back wins
  const away = -f, past = S.phase === 'play' && S.ball && (S.ball.y - y) * away > 0.4 && S.ball.vy * away > 0 && vy * away < 1; // the ball gone past him (and he is not running back after it)
  let name = 'idle', time = (now / 1000) % 2, contact = null, hands = null, yawT = yawNet, turnK = 10, fade = null, look = !!S.ball && !ov && !wb && !past, shout = null, tug = null;
  if (dv) {
    name = dv.name; time = dv.time; m.act = null; turnK = 18; look = false;
    if (S.ball && Math.abs(time - 0.4) < 0.3) hands = [{ event: 'contact', hand: 'R', target: v3(S.ball.x, S.ball.y, S.ball.z) }];
  } else if (sk && pl.acts[sk.name]) {
    const cm = meta.clips[sk.name], tc = cm.contact_time ?? (cm.contact || 20) / meta.fps;
    time = sk.elapsed < sk.toContact ? (sk.elapsed / sk.toContact) * tc : tc + (sk.elapsed - sk.toContact); name = sk.name; m.act = null; turnK = 18;
    if (Math.abs(time - tc) < 0.25 && (sk.at || S.ball)) { const q = sk.at || S.ball; contact = v3(q.x, q.y, q.z); } // the contact point, not the ball flying away
  } else {
    const rx = wb ? wb.rx : mood && mood.how !== 'let' && m.rxFor !== mood.t0 ? reactionFor(pl, mood) : null, rc = rx && rx.clip; // a point the walk-back handled reacts there only
    // a hard stop from a run: on clay a slide (the venue stamps its marks by the same rule), elsewhere the braking steps of run_turn
    if (!m.act && sp > MOVE_SP * 0.5) {
      const clayLike = ((C.surfaces[st.surface] || {}).base || st.surface) === 'clay'; // Monte Carlo slides and marks as clay
      if (clayLike && dec > SLIDE.dec && m.prevSp > SLIDE.sp && pl.acts.slide) m.act = { kind: 'slide', t: 0, y0: hv };
      else if (!clayLike && dec > TURN.dec && m.prevSp > TURN.sp && pl.acts.run_turn) m.act = { kind: 'turn', t: 0, y0: hv, rate: Math.min(2.5, Math.max(0.8, TURN.brake / Math.max(0.08, sp / Math.max(dec, 12)))), hold: 0 };
    }
    const a = m.act, rev = a && vx * Math.sin(a.y0) - vy * Math.cos(a.y0) < -0.25; // moving back along the run it braked from
    if (a && a.kind === 'turn') {
      if (!a.turning) { a.t = Math.min(TURN.brake, a.t + dts * a.rate); if (a.t >= TURN.brake) a.hold += dts; if (rev) a.turning = true; }
      else a.t += dts * TURN.rate;
      if (!a.turning && (a.hold > 0.1 || (sp > m.prevSp && sp > 2 && Math.cos(hv - a.y0) > 0.5))) m.act = null;   // a stop, not a turn (or it ran on)
      else if (a.t >= clipDur(pl, 'run_turn')) { m.act = null; m.yaw = wrapA(a.y0 + Math.PI); fade = 1; }      // turned: the root yaw is 180, hand over to the run at once
      else { name = 'run_turn'; time = a.t; yawT = a.y0; turnK = 30; }
    } else if (a && a.kind === 'slide') {
      a.t += dts; if ((a.t > 0.25 && (sp < 0.3 || (sp > 1.2 && sp > m.prevSp))) || a.t > 0.45) m.act = null; // stopped, running again, or done
      else { name = 'slide'; time = Math.min(a.t, SLIDE.hold); yawT = a.y0; turnK = 30; }
    }
    if (m.act) { /* the turn or slide above */ }
    else if (rc && pl.acts[rc] && sp < 0.8 && !(wb && wb.walk) && (m.react === mood.t0 ? now - m.reactAt < (reactLen(pl, rx) + 0.4) * 1000 : mt < 2)) {
      if (m.react !== mood.t0) { m.react = mood.t0; m.reactAt = now; } // the reaction starts once the player is at rest (players often jog back first)
      const d = clipDur(pl, rc), e = (now - m.reactAt) / 1000 * (rx.rate || 1); // a rate and a number of repeats, then hold the last frame
      name = rc; time = e >= d * (rx.reps || 1) ? d - 1e-3 : e % d; look = false; if (rx.shout) shout = { text: rx.shout, t: (now - m.reactAt) / 1000 };
      if (rx.tug) tug = (now - m.reactAt) / 1000;
    }
    else if (wb && wb.clip && pl.acts[wb.clip]) { name = wb.clip; time = wb.clipT; yawT = wb.hd; } // a walk-back gesture (walkBack)
    else if (sp > MOVE_SP) {
      // sideways at a moderate pace: the side shuffle, facing the net (a tennis player keeps the chest to the net between shots)
      const latL = vx * Math.cos(yawNet) + vy * Math.sin(yawNet), sh = latL > 0 ? 'shuffle_L' : 'shuffle_R'; // + = toward Scout's left (the model's +X)
      const shuffle = !far && sp < SHUFFLE.maxSp && Math.abs(latL) > SHUFFLE.side * sp && pl.acts[sh] && meta.clips[sh].speed;
      const bp = !!pl.acts.backpedal, rel = wrapA(hvF - yawNet), back = !far && Math.abs(rel) > 2.0 && sp < (bp ? BACKPEDAL_SP : BACK_SP), lv = gaitFor(m.gait, sp, !!pl.acts.stride);
      const g = shuffle ? sh : back ? (bp ? 'backpedal' : 'walk') : gaitClip(pl, lv), rev = back && !bp; // the walk played backwards only without the backpedal clip
      if (shuffle) { m.gait = 'walk'; const d = loopLen(pl, g); m.cyc = ((m.cyc + dts * Math.abs(latL) / (meta.clips[g].speed * SCOUT_SCALE) / d) % 1 + 1) % 1; name = g; time = loopAt(pl, g, m.cyc); yawT = yawNet; }
      else if (pl.acts[g] && meta.clips[g].speed) {
        m.gait = back ? 'walk' : lv; const d = loopLen(pl, g), rate = sp / (meta.clips[g].speed * SCOUT_SCALE);
        m.cyc = ((m.cyc + (rev ? -1 : 1) * dts * rate / d) % 1 + 1) % 1; name = g; time = loopAt(pl, g, m.cyc); // every gait clip lands the right foot at frame 1, so the phase carries over a switch
        yawT = back ? yawNet + Math.max(-0.6, Math.min(0.6, wrapA(hvF + Math.PI - yawNet))) : far ? hvF : yawNet + rel * (0.5 + 0.5 * smooth(0.4, 1.4, sp));
      }
    }
    if (name === 'idle') {
      if ((now - (vis.hopT || -1e9)) < 600 && pl.acts.split_step) { name = 'split_step'; time = (now - vis.hopT) / 1000; }
      else if (S.phase === 'play' || S.phase === 'toss' || (S.phase === 'ready' && S.server !== pl.who)) { name = pl.acts.ready ? 'ready' : 'idle'; time = loopAt(pl, name, (now / 1000 / loopLen(pl, name)) % 1); }
      else time = loopAt(pl, 'idle', (now / 1000 / loopLen(pl, 'idle')) % 1);
    }
  }
  if (dts > 0) m.prevSp = sp;
  // the turn: strokes, dives, the run_turn and the slide hold their facing as before (turnK above 10); the rest (the ready, the walks,
  // the runs, the shuffles) turn on a critically damped spring at YAW.w with a top rate, so a change of target (the net to the travel
  // line as he sets off) starts and ends the turn smoothly, not 14 deg in its first frame
  if (fade === 1) m.yv = 0;
  else if (turnK > 10) { const d = wrapA(yawT - m.yaw) * (1 - Math.exp(-turnK * dt)); m.yaw = wrapA(m.yaw + d); m.yv = dt > 0 ? Math.max(-YAW.max, Math.min(YAW.max, d / dt)) : 0; } // the spring takes over at this turn rate
  else if (dt > 0) { const e = wrapA(yawT - m.yaw), n = Math.ceil(dt / 0.01), h = dt / n; let yv = m.yv || 0, yw = 0;
    for (let i = 0; i < n; i++) { const ac = Math.max(-YAW.acc, Math.min(YAW.acc, YAW.w * YAW.w * (e - yw) - 2 * YAW.w * yv)); yv = Math.max(-YAW.max, Math.min(YAW.max, yv + ac * h)); yw += yv * h; }
    m.yv = yv; m.yaw = wrapA(m.yaw + yw); }
  pl.holder.rotation.set(0, m.yaw, 0);
  pl.rt.restore(name); // the rig skips the first frame of a new clip by itself
  setClip(pl, name, time, fade ?? (name === pl.cur ? 0.35 : 0.25));
  pl.mixer.update(0);
  holdArms(pl, /^(walk|run|stride|sprint)$/.test(name) && !hands && !contact, dt, !!(sk && name === sk.name) || !!dv || name === 'serve'); // the racquet held while he moves
  // the server holding the ball before his toss looks at his opponent, not down at the ball in his hand (Nelson: the eyes "locked on the
  // ball" looked down); from the toss the eyes take the ball up and on as before. The receiver keeps watching the server's ball
  const holds = S.phase === 'ready' && S.server === pl.who, opp = holds && players[pl.who === 'H' ? 'O' : 'H'];
  let lookAt = !look ? null : holds && opp && opp.holder ? opp.holder.position.clone().setY(1.0) : v3(S.ball.x, S.ball.y, Math.max(0.3, S.ball.z));
  const rigClip = sk && name === sk.name || hands ? name : null;
  // A left-hander (config hand -1; the sim already plays him mirrored): the rig solves a right-hander against the targets reflected in
  // his own side-to-side plane, then the drawn model is reflected (holder scale x -1) about that plane. So the racquet is in his left
  // paw and his forehand is on his left, where the sim hits it. The rig reads world matrices, so it never sees the negative scale
  const mir = pl.mirror, H0 = pl.holder.position.clone(), nX = new THREE.Vector3(Math.cos(m.yaw), 0, -Math.sin(m.yaw));
  const refl = p => p && p.clone().addScaledVector(nX, -2 * p.clone().sub(H0).dot(nX));
  pl.holder.scale.x = Math.abs(pl.holder.scale.x);
  if (mir) { contact = refl(contact); lookAt = refl(lookAt); if (hands) hands = hands.map(h => Object.assign({}, h, { target: refl(h.target) })); pl.holder.updateMatrixWorld(true); }
  // a big gap between the clip's contact point and the ball (the smash meets the ball overhead, the sim beside the body; the serve
  // reaches 2.40 m, the sim 2.75 m) is more than the arm warp can take: the body steps toward it, and on a serve or smash it leaves the
  // ground, on the same bell as the warp. The warp then closes the rest.
  if (contact && rigClip && !R.noWarp) {
    const cm = meta.clips[rigClip], w = pl.rt.contactWeight(cm, time);
    if (w > 0 && cm.contact_point_gltf) {
      pl.holder.updateMatrixWorld(true); const cp = pl.root.localToWorld(new THREE.Vector3().fromArray(cm.contact_point_gltf)), D = contact.clone().sub(cp);
      const air = rigClip === 'serve' || rigClip === 'smash', up = air ? Math.max(0, Math.min(0.4, D.y)) : 0; D.y = 0;
      const ex = D.length() - REACH_FREE; if (ex > 0) D.setLength(Math.min(ex, REACH_STEP)); else D.set(0, 0, 0);
      D.y = up; pl.holder.position.addScaledVector(D, w); pl.holder.updateMatrixWorld(true); // the rig reads the world matrix next
      pl.shadow.position.x += D.x * w; pl.shadow.position.z += D.z * w; // the shadow follows the step (it stays on the ground in a jump)
    }
  }
  pl.miss = pl.rt.apply(dt, { clip: rigClip, time, contactTarget: contact, handTargets: hands, lookTarget: lookAt, warp: !!(contact || hands) && !R.noWarp, look: !!lookAt && !rigClip && !R.noLook, springs: true });
  if (tug != null) tugPose(pl, tug); // after the rig (restore() puts the bones back next frame)
  if (mir) { pl.holder.position.copy(refl(pl.holder.position)); pl.holder.scale.x = -Math.abs(pl.holder.scale.x); pl.holder.updateMatrixWorld(true); pl.shadow.position.x = pl.holder.position.x; pl.shadow.position.z = pl.holder.position.z; }
  setShout(pl, shout);
  if (((C.surfaces[st.surface] || {}).base || st.surface) === 'clay') clayMarks(pl, st.G, sp, name); // the court marks follow the drawn feet
  // face: focus in play, happy or sad after a point, blink now and then
  if (pl.face && pl.face.morphTargetDictionary) {
    const d = pl.face.morphTargetDictionary, inf = pl.face.morphTargetInfluences, set = (k, v) => { if (d[k] != null) inf[d[k]] += (v - inf[d[k]]) * 0.25; };
    const rx = mood && mood.how !== 'let' && (mt < 1.8 || m.react === mood.t0 && now - m.reactAt < 4000) ? reactionFor(pl, mood) : null, fx = rx && rx.face; // a cast face wins: 'none' keeps a poker face
    const won = fx ? fx === 'happy' : mood && mood.v > 0 && (mt < 1.8 || name === 'celebrate'), lost = fx ? fx === 'sad' : mood && mood.v < 0 && (mt < 1.8 || name === 'groan' || name === 'dejected'), focus = !won && !lost && !fx && (S.phase === 'play' || S.phase === 'toss');
    set('happy', won ? 1 : 0); set('mouth_smile', won ? 1 : 0); set('sad', lost ? 1 : 0); set('mouth_frown', lost ? 0.8 : 0); set('focus', focus ? 0.7 : 0);
    pl.blinkT -= dt; if (pl.blinkT < -0.12) pl.blinkT = 2 + Math.random() * 3; if (d.blink != null) inf[d.blink] = pl.blinkT < 0 ? 1 : 0;
  }
}
R.venue = () => venue; R.cam = () => camera; // the venue (venue3d.js) and the camera, for the art checks (art/venues/scripts/polish_shots.mjs)
R.stats = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, venue: venue && venue.info(), item: players.O && players.O.item && { kind: players.O.item.name, ...players.O.item.userData, dispose: undefined } });
const dbg = pl => pl && { cur: pl.cur, w: pl.w, yaw: pl.mv.yaw, gait: pl.mv.gait, act: pl.mv.act && pl.mv.act.kind, actT: pl.mv.act && pl.mv.act.t, look: pl.lookKey, miss: pl.miss, warp: pl.rt.lastWarp };
R.debug = () => ({ H: dbg(players.H), O: dbg(players.O) });
R.players = players; // debug: scripted checks (hide or inspect the cast item)

R.render = st => {
  if (!R.ready) return;
  const { S, G, W, H, cam, dt, now, walk } = st;
  adaptQuality(dt);
  const cv = renderer.domElement, dpr = pixelRatio;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); }
  const key = st.surface; if (key !== worldKey) { buildWorld(key); worldKey = key; warm(); }
  // kit: each player's racquet and strings, and the venue's ball (the practice ball for drills and the machine)
  const opp = G.practice ? null : C.opponents[G.cur.opp];
  setRacquet(players.H, G.sel.racquet, G.sel.strings); setRacquet(players.O, opp && !opp.machine ? opp.racquet : null, opp && opp.strings);
  setLook(players.O, (opp || C.opponents.machine).look); // each opponent's fur and inner ears; the ball machine's feeder has its own
  setCast(players.O, G.practice ? 'machine' : G.cur.opp, opp && opp.cast, opp ? opp.hand : 1);
  setWalkOn(players.O, !G.practice && (!!walk || !!(G.match && !G.match.log.length && S.phase === 'ready'))); // before the first point, and at the change of ends
  setScout(players.H, G.scoutKit); // what Scout wears and how he celebrates (the locker)
  const bk = ballFor(key, G.practice ? 'practice' : 'match'); if (bk !== ballKey) { ballKey = bk; if (ball.material.map) ball.material.map.dispose(); ball.material.dispose(); ball.material = ballMaterial(THREE, bk); }
  if (ball.material && !ball.material.transparent) ballLate(); // a new ball material draws late too
  camera.fov = cam.fov; camera.aspect = W / H; camera.up.copy(v3(cam.up[0], cam.up[1], cam.up[2])); camera.position.copy(v3(...cam.p)); camera.lookAt(v3(...cam.t)); camera.updateProjectionMatrix();
  if (R.camHook) R.camHook(camera, players); // debug: a close camera on a player for scripted checks (like R.noWarp)
  venue.update(dt, { G, S, now, score: st.score, W, H, camera }); // net, scoreboard, marks, crowd, ends, stand hiding
  const rc = G.vis.ringH; G.vis.ringH = null; phaseRing.visible = !!rc && !walk; // game.js sets it each frame from the overlay pass
  updatePlayer(players.H, S.pl.H, S, st, walk && walk.H, dt); updatePlayer(players.O, S.pl.O, S, st, walk && walk.O, dt);
  if (rc) { const pr = phaseRing.userData, hp = players.H.holder.position; pr.band.material.color.set(rc); pr.marks.visible = !!G.vis.ringFw; pr.rim.visible = !!G.vis.ringHC; phaseRing.position.set(hp.x, 0.012, hp.z); } // under the drawn Scout (between points he walks back while the sim stands still)
  const B = S.ball, showBall = !!B && !walk;
  ball.visible = ballShadow.visible = showBall;
  if (showBall) { ball.position.copy(v3(B.x, B.y, B.z)); inPaw(S, ball.position); spinBall(ball, B, dt); const sq = G.vis.squash && now - G.vis.squash < 70; ball.scale.set(sq ? 1.35 : 1, sq ? 0.6 : 1, sq ? 1.35 : 1);
    ballShadow.position.set(B.x, 0.007, -B.y); const s = 1 + Math.min(1.2, B.z * 0.3); ballShadow.scale.set(s, s, s); ballShadow.material.opacity = Math.max(0.12, 0.4 - B.z * 0.08); }
  updateTrail(G.trail, showBall ? ball.position : null, H);
  updateArcs(G.paused ? 0 : dt);
  updatePuffs(G.vis.parts, H);
  { const on = showBall && playerBlocks(camera.position, ball.position); for (const m of xrayMeshes) m.visible = on; R.xrayOn = on; } // the x-ray only behind a player (R.xrayOn: scripted checks)
  ballDeco.setResolution(W * dpr, H * dpr); if (showBall) { const kH = ballMinSize(ball, camera, H); ball.scale.multiplyScalar(Math.max(Math.sqrt(kH), kH * BALL_FLOOR_PX / 6)); } // the soft floor (STYLE.md 3.1): a far ball stays visible but still grows; never under BALL_FLOOR_PX (a phone's Broadcast view drew it 2.4 px wide, camera QA 2026-10-29) as it comes closer
  const shCalls = shadowPass(); // before the frame: the court reads this frame's silhouettes
  renderer.render(scene, camera); renderer.info.render.calls += shCalls; R.shadowCalls = shCalls;
};
