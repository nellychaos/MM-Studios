// Three.js renderer for Scout Sixes. Reads sim state (window.__G) + overlay camera (window.__CAM); never writes to the sim.
import * as THREE from 'three';
import { placeScout } from './place.js';
import { createFieldDirector, setKit } from './fielders.js';
import { buildScout, applyFrame, toonGradient, outlineMaterial, loadScoutAssets } from './scout.js';
import { computeFrame, rootSim, FAMILY_LABEL, contactPoint , springFrame } from './anim.js';
import { runnerFrame } from './runners.js';
import { buildStadium, applyQualityToRenderer, getVenueVis } from './venues/stadium.js';
import { installPerfOverlay } from './venues/perf.js';
import { buildMachine } from './venues/nets.js';
import { buildCastItem } from './cast3d.js'; import { setCastBuilder, castItemOn } from './rig.js'; setCastBuilder(buildCastItem); // the shared cast items
import { unlockOf, COLOURS } from './progress.js'; // Scout's unlocked looks (the locker) // the Grok bowling machine (v27.2: the venue3d nets had none)
import './ui/controls.js'; // v24: input-type detection + Footwork/Shot wording (window.__ctl)
import { createMenu } from './ui/menu.js';
import { createNetsUI } from './ui/nets.js';
import './ui/coach.js'; // the coach read for Coach and Hints (window.SixesCoach)
window.createNetsUI = createNetsUI;
import { createTutorialUI } from './ui/tutorial.js';
import { createBallCard } from './ui/card.js'; // v26.2: the one bottom-right per-ball card
window.createBallCard = createBallCard; addEventListener('load', () => createBallCard());
window.createTutorialUI = createTutorialUI;
addEventListener('load', () => { if (!window.__tutorial) createTutorialUI({ getG: () => window.__G, onOpen: () => { for (const c of document.querySelectorAll('#ss-nets .ctl, #ss-nets .tally')) c.style.display = 'none'; }, onClose: () => { for (const c of document.querySelectorAll('#ss-nets .ctl, #ss-nets .tally')) c.style.display = ''; } }); });
import { createCastDirector } from './cast.js'; import { overChat, CHAT } from './overchat.js'; // the batters' word between overs
import { createBowler } from './bowler.js';
import { createStumps } from './stumps.js';
import { setBatLivery } from './scout.js';
import { buildScoutMesh, useScoutMesh } from './scout_mesh.js'; import { idlePre, idlePost } from './scout_idle.js'; import { setKitBrand } from './scout_kit.js'; // ?scoutmesh=1 -> single skinned-mesh Scout (compare)
import { getFormat, bowlerPun, applyVenueLabels, FORMATS } from './formats.js';
import { loadRig, rigReady, rigMeta, makeRabbit, hasClip, clipLen, placeRabbit, animate, faceMood, runCycle } from './rig.js'; // the shared Scout rig (art/scout/)
import { buildBat as buildKitBat, cricketBallFor, cricketBallMaterial, spinMesh, buildStumps as buildKitStumps } from '../../../smash/kit3d.js'; // the shared kit (art/kit/KIT.md section 6)
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches; // phones: the draw-call budget (STYLE.md section 9: 40)
import * as SixesPlacement from './ui/placement.js'; window.SixesPlacement = SixesPlacement; // the protected corridor and card spots (main.js, the first match)
import { buildVenue, decorateBall, ballMinSize, CRICKET_BALL } from '../../../smash/venue3d.js'; // the MM Studios grounds (art/venues/STYLE.md, SIXES-SPEC.md)
applyVenueLabels(window.SCOUT_CFG); window.__bowlerPun = bowlerPun; window.__formats = FORMATS; window.__getFormat = getFormat;
const Sim = window.ScoutSim, C0 = window.SCOUT_CFG; window.__dynStumps = true;
const t3 = (x, y, z) => new THREE.Vector3(x, -y, z); // sim (x off, y toward batter, z up) -> three (right-handed, +x shows on screen right)
const url = new URLSearchParams(location.search);
const glc = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
function size() { const W = glc.clientWidth || innerWidth, H = glc.clientHeight || innerHeight, /* the canvas's own box (see main.js resize) */ q = (() => { try { return localStorage.getItem('ss_quality'); } catch (e) { return null; } })(); let pr = Math.min(q === 'low' ? 1 : q === 'high' ? 2 : 1.5, devicePixelRatio || 1); /* the pixel-ratio cap follows Stadium detail */ if (W * H * pr * pr > 2.2e6) pr = Math.max(1, Math.sqrt(2.2e6 / (W * H))); renderer.setPixelRatio(pr); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); }
const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 900); camera.up.set(0, 0, 1);
addEventListener('resize', size); size(); if (window.ResizeObserver) new ResizeObserver(size).observe(glc); // see main.js: the box can change with no resize event
const _hemi0 = new THREE.HemisphereLight(0xdfefff, 0x4a6a3a, 1.3); _hemi0.userData._stadiumLight = true; scene.add(_hemi0); const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(30, 20, 60); sun.userData._stadiumLight = true; scene.add(sun);
const grad = toonGradient(); const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap: grad });

// ---------- world (photoreal venues: src/venues/stadium.js) ----------
const world = new THREE.Group(); scene.add(world); let venueBuilt = null, qualityBuilt = null, stadiumBusy = false;
let stadiumQuality = (function () { try { return localStorage.getItem('ss_quality') || 'med'; } catch (e) { return 'med'; } })();
function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
let stadiumPending = null;
function buildWorld(C, vid) {
  if (stadiumBusy) { stadiumPending = [C, vid]; return; } stadiumBusy = true; venueBuilt = vid; qualityBuilt = stadiumQuality; applyFmt(vid);
  const done = () => { warmVenue(vid, qualityBuilt); stadiumBusy = false; const p = stadiumPending; stadiumPending = null; if (p && (p[1] !== venueBuilt || qualityBuilt !== stadiumQuality)) buildWorld(p[0], p[1]); };
  if (url.has('oldground')) { buildStadium(THREE, world, scene, renderer, C, vid, stadiumQuality).then(done).catch(err => { console.error('stadium build failed', vid, err); done(); }); return; }
  try { buildGround(C, vid); } catch (err) { console.error('ground build failed', vid, err); } done();
}
// the MM Studios ground (venue3d.js). Its shaders work in a Y-up world, so it has its own scene, drawn first with the game camera turned into
// that frame (Z-up (x, y, z) -> Y-up (x, z, -y), which puts the batter's stumps at venue y -10.06 under t3(sim)); the game scene then draws
// on top with the same view, so the depth buffer is shared. The venue's key light is mirrored into the game scene for the rabbits.
const GROUND_OF = { subcontinent: 'kolkata', english: 'nw8', aussie: 'mcg', nets: 'nets', village: 'village', bridgetown: 'bridgetown', wellington: 'wellington', capetown: 'capetown', dharamsala: 'dharamsala' };
const venueScene = new THREE.Scene(), venueCam = new THREE.PerspectiveCamera(40, 1, 0.1, 900), Q_YUP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), Q_ZUP = Q_YUP.clone().invert();
const keyLight = new THREE.DirectionalLight(0xffffff, Math.PI); venueScene.add(keyLight, keyLight.target);
const keyMirror = new THREE.DirectionalLight(0xffffff, Math.PI); keyMirror.visible = false; scene.add(keyMirror, keyMirror.target);
let venue3 = null;
function buildGround(C, vid) {
  if (venue3) { venueScene.remove(venue3.group); venue3.dispose(); venue3 = null; }
  while (world.children.length) world.remove(world.children[0]); // the old stadium, if one was built
  venue3 = buildVenue(THREE, GROUND_OF[vid] || 'mcg', C, { scene: venueScene, renderer, keyLight, base: '../../smash/assets/venues/', boundary: C.boundaryR || 60, stumps: false, umpires: false,
    tier: stadiumQuality === 'low' ? 'phone' : stadiumQuality === 'high' ? 'desktop' : matchMedia('(pointer: coarse)').matches ? 'phone' : undefined }); // v27.3 Settings > Stadium detail: Low = the phone venue, High = the full venue, Medium = the device's
  venueScene.add(venue3.group); window.__venue3 = venue3; scene.fog = venueScene.fog; keyMirror.visible = true;
  // QA perf: the cricket venue never moves an object after it is built (its update changes uniforms, visibility, the scoreboard and the
  // net shape; only a change of ends turns it, which Sixes never does), so its matrices are set once here, not walked every frame
  venueScene.updateMatrixWorld(true); venueScene.matrixWorldAutoUpdate = false;
  for (const o of [_hemi0, sun]) o.visible = false; // the venue lights the scene (its key light, fog and clear colour)
}
window.__setStadiumQuality = (q) => { stadiumQuality = q || 'med'; try { localStorage.setItem('ss_quality', stadiumQuality); } catch (e) {} qualityBuilt = null; size(); };
window.__getStadiumQuality = () => stadiumQuality;
// v24 sweep: only rebuild when the venue or quality actually changed. The old version tore the stadium down and rebuilt it at
// innings start even after the venue screen had already built it, which is what made the ground pop in under the first ball.
window.__rebuildStadium = (C, vid) => { vid = vid || venueBuilt || C0.defaultVenue; if (vid === venueBuilt && qualityBuilt === stadiumQuality && (stadiumBusy || warmed[vid + '|' + stadiumQuality])) return; venueBuilt = null; qualityBuilt = null; buildWorld(C, vid); };
// v24 preload/warm: after a build, upload every texture and compile every shader (renderer.compileAsync) before the scene is shown.
const warmed = {}; let warmBusy = 0;
function warmVenue(vid, q) { const key = vid + '|' + q; if (warmed[key]) return; warmBusy++;
  const texs = new Set(); scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const v = m[k]; if (v && v.isTexture) texs.add(v); } });
  if (scene.background && scene.background.isTexture) texs.add(scene.background);
  try { texs.forEach(t => renderer.initTexture(t)); } catch (e) {}
  const vis = []; scene.traverse(o => { if (o.visible === false) { vis.push(o); o.visible = true; } }); // compile hidden actors (bowler kinds, fielders, clatter) too
  const fin = () => { warmBusy--; if (venueBuilt === vid && qualityBuilt === q) warmed[key] = true; };
  let pr; try { renderer.compile(scene, camera); pr = new Promise(r => setTimeout(r, 0)); /* sync compile under the veil: compileAsync races stadium rebuilds (three r169 checkMaterialsReady on disposed materials) */ } catch (e) { pr = Promise.resolve(); }
  vis.forEach(o => { o.visible = false; }); // the program list is collected synchronously; restore visibility at once
  Promise.race([pr, new Promise(r => setTimeout(r, 8000))]).then(fin, fin); }
window.__sceneReady = () => { const G = window.__G, vid = (G && G.venue) || C0.defaultVenue; return !!(window.SCOUT_3D_READY && fieldDir && !stadiumBusy && venueBuilt === vid && qualityBuilt === stadiumQuality && warmed[vid + '|' + stadiumQuality]); };
if (url.has('debug') || url.has('perf')) { window.__r3scene = scene; window.__r3venue = venueScene; }
if (url.has('perf')) installPerfOverlay(renderer); // v27.2 the ?perf overlay (fps, frame time, draw calls) for real devices; the old ground builder used to start it
window.__r3info = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, texs: renderer.info.memory.textures, progs: renderer.info.programs ? renderer.info.programs.length : 0 });
window.__warmState = () => ({ warmed: Object.keys(warmed), busy: stadiumBusy, venueBuilt, qualityBuilt, warmBusy });
// veil: covers the pitch while the ground is building/warming once an innings has started (the sim is held, see main.js)
const veil = document.createElement('div'); veil.id = 'ss-veil'; veil.innerHTML = '<div><div class="sp"></div>Rolling the pitch…</div>';
veil.style.cssText = 'position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:#0A0805;color:#F2EBE8;font:600 15px Inter,system-ui,sans-serif;letter-spacing:.02em;transition:opacity .25s';
{ const st = document.createElement('style'); st.textContent = '#ss-veil .sp{width:28px;height:28px;margin:0 auto 10px;border-radius:50%;border:3px solid rgba(255,84,8,.25);border-top-color:#FF5408;animation:ssv 0.8s linear infinite}@keyframes ssv{to{transform:rotate(360deg)}}'; document.head.appendChild(st); }
addEventListener('DOMContentLoaded', () => document.body.appendChild(veil)); if (document.body) document.body.appendChild(veil);
let veilOn = false; function setVeil(on) { if (on === veilOn) return; veilOn = on; if (on) { veil.style.display = 'flex'; veil.style.opacity = '1'; } else { veil.style.display = 'none'; veil.style.opacity = '0'; } } // off at once, no fade: the ball's run-up starts in the same frame, and a fading veil sat over the bowler
window.__veil = setVeil;
setInterval(() => { const M = window.__scoutMenu, playing = M && M.state && M.state.screen === 'play'; setVeil(!!(playing && window.__sceneReady && !window.__sceneReady())); }, 100);
window.createScoutMenu = createMenu;
window.__venueVis = getVenueVis;
window.__applyQualityToRenderer = (q) => applyQualityToRenderer(renderer, q || stadiumQuality);

// ---------- actors (glTF rabbits preferred; procedural fallback until load finishes) ----------
function blob(r, op) { const t = canvasTex(64, 64, g => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, `rgba(0,0,0,${op})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.position.z = 0.02; m.renderOrder = 1; return m; }
function person(color) { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.85, 4, 10), toon(color)); body.rotation.x = Math.PI / 2; body.position.z = 0.75; const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), toon(0xf0c8a0)); head.position.z = 1.55;
  const ol = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.85, 4, 10), outlineMaterial(0x101830, 0.03)); ol.rotation.x = Math.PI / 2; ol.position.z = 0.75; const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.55, 3, 6), toon(color)); arm.position.set(0.3, 0, 1.2); g.add(body, ol, head, arm, blob(0.5, 0.35)); g.userData.arm = arm; return g; }
let fieldDir = null, castDir = null, scout = null;
let bowlerDir = null, fmtApplied = null;
const hzTrack = { S: null, tick: 0, hz: 0, v: 0 }; // v26 shuffle velocity for the stepping feet
// the ball: the kit's cricket ball for the ground and format (unlit, seam and stamp), a 1.5 px ring and a 6 px floor (SIXES-SPEC section 3)
// DEPTH.md section 6 (sixes-cast): the tell in the ball's flight for a bowler whose cast action declares one (config cast[id].action.read). The ball's
// seam is its equator (local y is the seam's axis, smash/kit3d.js). 'seam': the seam stands up along the flight, leaned toward the slips for the
// outswinger and toward fine leg for the inswinger by the delivery's seamTilt, and the ball spins about that axis (backspin), so the seam holds its
// angle all the way. 'wrist': the seam stands across the flight and the ball turns about the line of flight the way it will turn off the pitch
// (the googly the other way to the leg-break: a sharp eye picks it in the air). Presentation only
const readOf = (C, S) => { const a = S.d && C.cast && C.cast[S.d.bowler] && C.cast[S.d.bowler].action; return (a && a.read) || null; };
const _Y = new THREE.Vector3(0, 1, 0), _seamN = new THREE.Vector3(); let seamS = null;
function seamN(rd, d) { if (rd === 'wrist') return _seamN.set(1, 0, 0); const a = ((d.tell && d.tell.seamTilt) || 0) * Math.PI / 180; return _seamN.set(Math.cos(a), 0, -Math.sin(a)); }
const ball = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), cricketBallMaterial(THREE, cricketBallFor('mcg', 'Test'))); scene.add(ball); window.__ballMesh = ball; window.__cam3 = camera; // for the checks (and art/venues/scripts/polish_shots.mjs) (tools/live_fixes_check.mjs throws)
// v27.2 x-ray (as Smash 63383ec): where Scout or anyone stands between the camera and the ball, a see-through ball with a dark rim shows
// through, so the ball is never hidden in the last moments before a swing. Drawn only where it is behind something.
const xrayShells = []; // phones: shown only while a rabbit stands between the camera and the ball (ballBlocked); desktop: always (they draw only where the ball is hidden)
{ const xray = (color, opacity, scale, order) => { const m = new THREE.Mesh(ball.geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthFunc: THREE.GreaterDepth, side: scale > 1 ? THREE.BackSide : THREE.FrontSide }));
    m.scale.setScalar(scale); m.renderOrder = order; m.frustumCulled = false; ball.add(m); xrayShells.push(m); };
  xray(0x0a0805, 0.55, 1.3, 10); xray(0xf2ebe8, 0.7, 1.0, 11); }
const ballDeco = decorateBall(THREE, ball, { color: null, outline: CRICKET_BALL.red.outline }); const seam = { rotation: new THREE.Euler(), material: { color: new THREE.Color() } }; // the old seam ring is gone (the texture carries the seam)
const ballShadow = blob(0.22, 0.85); scene.add(ballShadow);
// one draw call for every player's blob shadow (phones: the draw-call budget). playerBlob(r) returns a stand-in Object3D that the
// callers move and hide as before; syncBlobs() copies the visible stand-ins into the instanced mesh just before the render
const blobProxies = [], _bm = new THREE.Matrix4(), _bs = new THREE.Vector3();
const blobMesh = (() => { const t = canvasTex(64, 64, g => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), 24); m.renderOrder = 1; m.frustumCulled = false; m.count = 0; m.name = 'playerShadows'; /* tools/pitch_ghost.mjs finds the drawn shadows by this name */ scene.add(m); return m; })();
function playerBlob(r) { const o = new THREE.Object3D(); o.position.z = 0.02; o.userData.r = r; blobProxies.push(o); return o; }
function syncBlobs() { let n = 0; for (const o of blobProxies) { if (!o.visible || !o.parent || n >= blobMesh.instanceMatrix.count) continue; _bm.compose(o.position, o.quaternion, _bs.copy(o.scale).multiplyScalar(o.userData.r)); blobMesh.setMatrixAt(n++, _bm); }
  blobMesh.count = n; blobMesh.instanceMatrix.needsUpdate = true; window.__blobs = n; }
// faint ball trail (Line of recent positions)
const trailN = 22; const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(trailN * 3), 3));
const trailMat = new THREE.LineBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.45, depthWrite: false }); const ballTrail = new THREE.Line(trailGeo, trailMat); ballTrail.frustumCulled = false; scene.add(ballTrail);
const trailBuf = [];
// v27.2 the ball is drawn 1.6x real size (the Grok build's 0.058 m read), visual only: the sim keeps C.ballR; the soft floor sits on top
const BALL_VIS = 1.6, BALL_FLOOR_PX = 4; // the drawn ball's scale; the least it is ever drawn across on screen (px)
// v27.2 the nets bowling machine at the bowler's crease, where the Grok nets ground had it; the nets show it while 'Machine' is on
const netsMachine = buildMachine(THREE); netsMachine.position.copy(t3(0.6, C0.releaseY - 0.35, 0)); netsMachine.visible = false; scene.add(netsMachine);
window.__netsSetMachine = on => { netsMachine.visible = !!on; };
let scoutShadow = null; const _shv = new THREE.Vector3(); const stumps = createStumps(THREE, scene, C0, t3, toon); window.__stumps = stumps;
// the bowler's-end stumps: the kit set, static (the striker's end above keeps its physics for the bowled clatter). The kit is Y-up.
const farStumps = buildKitStumps(THREE); farStumps.group.rotation.x = Math.PI / 2; farStumps.group.position.copy(t3(0, -C0.stumpsY, 0)); scene.add(farStumps.group); if (matchMedia('(pointer: coarse)').matches) farStumps.group.traverse(o => { if (o.isMesh && o.material && o.material.side === THREE.BackSide) o.visible = false; });
// phones: the far stumps and bails as one mesh (5 draw calls -> 1); vertex colours carry the stump and bail colours. They never move
if (PHONE) { farStumps.group.updateMatrixWorld(true); const inv = farStumps.group.matrixWorld.clone().invert(), parts = []; let mat0 = null;
  farStumps.group.traverse(o => { if (!o.isMesh || !o.visible) return; const g = o.geometry.clone(); g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const n = g.attributes.position.count, col = new Float32Array(n * 3), c = o.material.color;
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g); mat0 = mat0 || o.material; o.visible = false; });
  const merged = parts.length ? mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g)) : null;
  if (merged && mat0) { const m = mat0.clone(); m.color.setRGB(1, 1, 1); m.vertexColors = true; const mesh = new THREE.Mesh(merged, m); mesh.name = 'far_stumps_merged'; farStumps.group.add(mesh); } }
function bootActors() {
  fieldDir = createFieldDirector(scene, C0, Sim, t3, playerBlob); window.__fieldDir = fieldDir;
  castDir = createCastDirector(scene, C0, t3, playerBlob); window.__castDir = castDir;
  // the mechanics bench (tools/mechanics/sixes): every actor's world position, facing (rad, Z-up world), visibility (the whole parent
  // chain), clip, clip weight and time, and both toes. Read only
  // the toe of the kit bat in world space: the end of the bat's longest axis away from the hand (found once from its meshes)
  const batToeOf = R => { const b = R && R.bat; if (!b) return null; if (!b.userData.toeL) { b.updateMatrixWorld(true); const inv = b.matrixWorld.clone().invert(), lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = lo.clone().multiplyScalar(-1);
      b.traverse(o => { if (!o.geometry) return; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, m = inv.clone().multiply(o.matrixWorld); for (let i = 0; i < 8; i++) { const c = new THREE.Vector3(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m); lo.min(c); hi.max(c); } });
      const ext = hi.clone().sub(lo), ax = ext.x >= ext.y && ext.x >= ext.z ? 'x' : ext.y >= ext.z ? 'y' : 'z', toe = lo.clone().add(hi).multiplyScalar(0.5); toe[ax] = Math.abs(hi[ax]) > Math.abs(lo[ax]) ? hi[ax] : lo[ax]; b.userData.toeL = toe; }
    return b.localToWorld(b.userData.toeL.clone()).toArray().map(v => +v.toFixed(3)); };
  window.__actorsDbg = () => { const out = [], V3 = () => new THREE.Vector3(), Q = new THREE.Quaternion();
    const shown = o => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
    const add = (who, R) => { if (!R || !R.holder) return; const p = R.holder.getWorldPosition(V3()), fw = new THREE.Vector3(0, 0, 1).applyQuaternion((R.bones.hips || R.root).getWorldQuaternion(Q)), a = R.acts[R.cur]; // the facing that is drawn: the hips
      out.push({ who, x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), yaw: +Math.atan2(fw.y, fw.x).toFixed(3), vis: shown(R.holder), clip: R.cur, w: +(R.w[R.cur] || 0).toFixed(3), t: a ? +a.time.toFixed(3) : null,
        toeL: R.bones.toeL ? R.bones.toeL.getWorldPosition(V3()).toArray().map(v => +v.toFixed(3)) : null, toeR: R.bones.toeR ? R.bones.toeR.getWorldPosition(V3()).toArray().map(v => +v.toFixed(3)) : null,
        batToe: who === 'striker' || who === 'nonstriker' ? batToeOf(R) : undefined }); }; // the toe of the bat (the running lab: grounded over the line)
    add('striker', batter); if (castDir) { add('nonstriker', castDir.ns.rig); add('umpireB', castDir.umpBowl.rig); add('umpireS', castDir.umpSq.rig); }
    if (bowlerDir) add('bowler', bowlerDir.f.rig); if (fieldDir) fieldDir.team.forEach(f => add('f:' + f.name, f.rig));
    const R = window.__runNow; return { actors: out, run: R ? { sState: R.sState, nState: R.nState, sv: +R.sv.toFixed(2), nv: +R.nv.toFixed(2), s: +R.s.toFixed(3), n: +R.n.toFixed(3), vEst: runSt.v != null ? +runSt.v.toFixed(2) : null, end: !!R.end } : null }; };
  bowlerDir = createBowler(scene, t3, playerBlob); window.__bowlerDir = bowlerDir;
  scout = useScoutMesh() ? buildScoutMesh() : buildScout(); scene.add(scout.group);
  scoutShadow = playerBlob(0.45); scene.add(scoutShadow);
  if (rigReady()) { batter = makeRabbit(scene, 'scout'); scout.group.visible = false; if (window.__sixesWear) window.__sixesWear(); } // the new rig bats; the old rabbit only supplies the stance spot
}
// ---------- the batter on the shared rig: the stroke clip for the sim's stroke, timed by the sim, the bat warped onto the ball ----------
let batter = null, batKey = '';
const STROKE_CLIP = { fdef: 'fdef', bdef: 'bdef', straight: 'straight', cover: 'cover_drive', ondrive: 'ondrive', flick: 'flick', glance: 'glance', scoop: 'glance', bpunch: 'bpunch',
  cut: 'cut', latecut: 'latecut', fcut: 'cut', pull: 'pull', hook: 'hook', slog: 'slog' };
function strokeClip(sw, hx) { // the clip for a swing: the sim's grammar cell, else the drive family by aim and foot
  let n = STROKE_CLIP[sw.gram]; if (!n) { const aim = Math.atan2(sw.ax, -sw.ay) * 180 / Math.PI; n = hx < 0 ? (aim < -40 ? 'pull' : aim > 40 ? 'cut' : 'bpunch') : sw.loft > 0.5 ? 'slog' : aim > 25 ? 'cover_drive' : aim < -25 ? 'ondrive' : 'straight'; }
  return hasClip(batter, n) ? n : 'cover_drive'; }
function setBat(id) { if (!batter || !batter.socket || id === batKey) return; batKey = id; if (batter.bat) { batter.socket.remove(batter.bat); batter.bat.userData.dispose(); }
  batter.bat = buildKitBat(THREE, id, { lod: PHONE ? 'lo' : 'hi', outline: !PHONE }); batter.socket.add(batter.bat); } // phones: no bat outline (the draw-call budget; a few pixels wide there)
const _cp = new THREE.Vector3(), runSt = { state: null, t0: 0, heading: Math.PI / 2, S: null, turn: null, off: null, offT: 0 };
// the striker running: run_bat at the run's speed; run_turn when the run turns (the clip turns Scout 180 degrees in the air and its last
// frame is run_bat frame 0 the other way, so the heading flips only when the clip ends); run_slide_bat when the sim dives him for the line
// (its bat_down on the dive's start, so the bat crosses the line as the sim's extra reach does; run_dive on a rig without it).
// The run's speed: R.sv is 0 at the live end of the sim's track, so it comes from runV (the smoothed finite difference of R.s).
// Times are sim seconds (runV.t), so slow motion slows the feet too.
const TURN_S = 0.55; // run_turn from 0.08 s before its ground event to its end in 0.55 s: the sim's 0.32 s turn and the first steps back
function runBatter(R, dt) {
  const now = runV.t != null ? runV.t : performance.now() / 1000, st = R.sState, ev = n => ((rigMeta().clips[n] || {}).events || {});
  const v = Math.abs(R.sv) > 0.05 ? R.sv : runV.v, moving = Math.abs(v) > 0.3, sinH = Math.sin(runSt.heading); runSt.v = v; runSt.s = R.s;
  if (runSt.S !== window.__G.S) { runSt.S = window.__G.S; runSt.turn = null; runSt.heading = Math.PI / 2; runSt.t0 = now; // a new run: ease from where the stroke left Scout
    runSt.off = batter.holder.position.clone().sub(scout.group.position); runSt.off.z = 0; if (runSt.off.length() > 1) runSt.off.setLength(1); runSt.offT = now; }
  if (st !== runSt.state) { runSt.state = st; runSt.t0 = now; }
  // a turn: the sim turns him at the crease, or the run reverses (a "no" after going)
  if (runSt.turn == null && hasClip(batter, 'run_turn') && ((st === 'turn' && runSt.turnOf !== runSt.t0) || (moving && Math.sign(v) !== Math.sign(sinH)))) { runSt.turn = now; runSt.turnOf = runSt.t0; } // once per turn state
  let clip = null, time = null;
  if (runSt.turn != null) { const t0 = (ev('run_turn').ground || { time: 0.333 }).time - 0.08, len = clipLen(batter, 'run_turn') - 0.01, ct = t0 + (now - runSt.turn) * (len - t0) / TURN_S;
    if (ct < len) { clip = 'run_turn'; time = ct; } else { runSt.turn = null; runSt.heading = sinH > 0 ? -Math.PI / 2 : Math.PI / 2; batter.runT = 0; runSt.cut = true; } } // turned: a cut to run_bat frame 0 the other way (its exact match); a stop then blends into the stance
  if (!clip && st === 'dive') { const sl = hasClip(batter, 'run_slide_bat'), dc = sl ? 'run_slide_bat' : hasClip(batter, 'run_dive') ? 'run_dive' : null; // a close run-out: the bat slid over the line (the dive if the rig lacks it)
    if (dc) { clip = dc; time = Math.min(clipLen(batter, dc) - 0.01, (sl ? (ev(dc).bat_down || { time: 0.333 }) : (ev(dc).launch || { time: 0.27 })).time + now - runSt.t0); } }
  const pos = scout.group.position.clone(); if (runSt.off) pos.addScaledVector(runSt.off, 1 - Math.min(1, (now - runSt.offT) / 0.3)); // 0.3 s from the stroke's spot
  const bodyRaw = runSt.lastPos && now > runSt.lastT ? Math.hypot(pos.x - runSt.lastPos.x, pos.y - runSt.lastPos.y) / (now - runSt.lastT) : 0; if (now > runSt.lastT) runSt.body = (runSt.body || 0) + (bodyRaw - (runSt.body || 0)) * Math.min(1, (now - runSt.lastT) / 0.08);
  const body = runSt.body || 0; runSt.lastPos = pos.clone(); runSt.lastT = now; // the drawn body's own speed, smoothed over 0.08 s (the ease from the stroke moves it too) // the drawn body's own speed (the ease from the stroke moves it too)
  if (!clip && runSt.cut) { const rc = runCycle(batter, dt, Math.max(body, 1.2), true); clip = rc.clip; time = rc.time; } // the frame of the cut is run_bat frame 0
  // the clip and its rate follow the drawn body (smooth every frame); the sim's speed gives the direction and the turns
  if (!clip) { runSt.go = runSt.go ? body > 0.3 : body > 0.6; if (moving) runSt.heading = v < 0 ? -Math.PI / 2 : Math.PI / 2; const rc = runSt.go ? runCycle(batter, dt, body, true) : null; clip = rc ? rc.clip : 'bat_stance'; time = rc ? rc.time : null; }
  placeRabbit(batter, pos, runSt.heading); animate(batter, dt, { clip, time, fade: runSt.cut ? 1 : undefined }); runSt.cut = false; // a cut at the turn's end: a blend would spin the body through 90 degrees
}
// v31: the striker running, from the sim's live runner (sim.js stepRunner) through the shared director (runners.js): his own line, the
// clip's key moment on the sim's tick (run_turn's ground, run_slide_bat's over, run_dive's launch), the turn to the ball's side. He leaves
// the stroke's spot over 0.3 s (no jump). Sim seconds, so slow motion slows the feet too
const runMem = {}; let runOff = null;
function drawRunner(S, C, dt) {
  const hz = C.hz, t = (S.phase === 'done' ? S.tick + (window.__runPost || 0) * hz : S.tick) / hz, dts = Math.max(0, t - (runMem.tPrev ?? t)); runMem.tPrev = t;
  const f = runnerFrame(runMem, S, C, 's', batter, scout.group.position.x, t, dts, S.run.s.end === 0 ? -C.running.strikerStartP : null); if (!f) return false;
  const pos = t3(f.x, f.y, 0);
  if (!runOff || runOff.S !== S) { const o = batter.holder.position.clone().sub(pos); o.z = 0; if (o.length() > 1) o.setLength(1); runOff = { S, o, t0: t }; }
  pos.addScaledVector(runOff.o, 1 - Math.min(1, (t - runOff.t0) / 0.3));
  let clip = f.clip, time = f.time;
  if (f.loco && (f.speed > 0.25 || f.accel)) { const rc = runCycle(batter, dts, f.accel ? Math.max(f.speed, 1.0) : f.speed, true); clip = rc.clip; time = rc.time; } // the first stride of a start plays the gait at once else if (f.loco || f.stand) { clip = hasClip(batter, 'idle') ? 'idle' : 'bat_stance'; time = null; } // front-on (bat_stance is side-on: a 90 degree hip turn to the run)
  placeRabbit(batter, pos, f.heading); animate(batter, dt, { clip, time, fade: f.fade, layer: f.layer }); runMem.drawYaw = f.heading + (f.clipYaw || 0); // the facing a following clip starts from (a run-out mid-spin)
  return true;
}
// Scout wears what the locker says (looks only: never read by the sim); the menu calls it after a change
// the gap from the bat's sweet spot to the ball, in metres (the mechanics bench, X2)
window.__batGap = () => { if (!batter || !batter.rt) return null; return +batter.rt.sweetSpot('bat').distanceTo(ball.position).toFixed(3); }; // the bat's sweet spot (the point the warp puts on the ball)
// the bat-path bake (tools/batting/bake.mjs, BATTING.md 3b): every bat clip posed at clip times 0, step, 2 step ... with the holder at the
// origin facing the bowler, no warp and no look; per sample the bat's sweet spot, its long axis (handle to toe), its face normal and its
// width axis, in sim space (x off, y toward the keeper, z up) relative to the holder. The sim's bat is this pose moved to the batter's root
window.__batBake = (step = 1 / 120, guard = true) => { if (!batter || !batter.bat || !batter.socket) return null; const g0 = batter.rt.opts.bodyGuard; batter.rt.opts.bodyGuard = guard; const meta = rigMeta(), out = { step, guard: [+scout.group.position.x.toFixed(4), +(-(scout.group.position.y + STANCE_FWD)).toFixed(4)], clips: {} }, B = batter.bat, sY = B.userData.sweetY; // guard: the holder's spot at his mark (updateBatter), sim x, y
  const sim = v => [+v.x.toFixed(5), +(-v.y).toFixed(5), +v.z.toFixed(5)], dir = (a, b) => { const d = b.clone().sub(a).normalize(); return sim(d); };
  for (const [name, cm] of Object.entries(meta.clips)) { if (cm.prop !== 'bat' || !hasClip(batter, name) || !(cm.contact_time != null || name === 'bat_stance' || name === 'leave')) continue; /* the strokes, the stance and the leave */ const len = clipLen(batter, name), S = [];
    // posed twice, the skins updated between: the rig's body guard (strokes-2) reads the torso from the skinned body, whose bone matrices a
    // render updates; in play the torso is the frame before's, which at a clip's pace is this pose
    for (let t = 0; t <= len + 1e-6; t += step) { placeRabbit(batter, { x: 0, y: 0, z: 0 }, Math.PI / 2); const ct = Math.min(t, len - 1e-3); animate(batter, 0, { clip: name, time: ct, fade: 1 }); batter.holder.updateMatrixWorld(true);
      batter.holder.traverse(o => { if (o.isSkinnedMesh) o.skeleton.update(); }); animate(batter, 0, { clip: name, time: ct, fade: 1 }); batter.holder.updateMatrixWorld(true);
      const p = batter.rt.sweetSpot('bat') /* the runtime's sweet spot: the point the contact warp and the clips' contact points use */, up = B.localToWorld(new THREE.Vector3(0, sY / B.scale.y - 0.1, 0)), fz = B.localToWorld(new THREE.Vector3(0, sY / B.scale.y, 0.1)), wx = B.localToWorld(new THREE.Vector3(0.1, sY / B.scale.y, 0));
      S.push([...sim(p), ...dir(up, p), ...dir(p, fz), ...dir(p, wx)]); }
    out.clips[name] = { len: +len.toFixed(4), tc: cm.contact_time ?? null, samples: S }; }
  batter.rt.opts.bodyGuard = g0; return out; };
// the batting lab (tools/batting/lab.mjs): the drawn bat's sweet spot and the drawn ball (three's space), and the contact time of the clip on show
window.__batLab = () => { if (!batter || !batter.rt) return null; const s = batter.rt.sweetSpot('bat'), D = window.__batterDbg || {}, cm = D.clip && rigMeta().clips[D.clip];
  const bs = window.__G && window.__G.S && Sim.batState ? Sim.batState(window.__G.S) : null; // the sim's bat sweet spot (three's space) to compare with the drawn one
  return { s: [s.x, s.y, s.z], b: [ball.position.x, ball.position.y, ball.position.z], tc: cm && cm.contact_time != null ? cm.contact_time : null, sim: bs ? [bs.sweet[0], -bs.sweet[1], bs.sweet[2]] : null, holder: [batter.holder.position.x, batter.holder.position.y, batter.holder.position.z], simRoot: bs ? [bs.root[0], -bs.root[1], 0] : null }; };
window.__sixesWear = () => { const P = window.__sixesProgress; if (!batter || !P) return;
  const K = COLOURS[P.wearing('colours')]; // a colour set recolours every item (depth, DEPTH.md); none keeps each item's own colours
  for (const slot of ['head', 'wrists']) { const id = P.wearing(slot), U = id && unlockOf(id);
    const item = U && U.item ? (K ? Object.assign({}, U.item, { colours: Object.assign({}, U.item.colours, { main: K.main, trim: K.trim }) }) : U.item) : null; castItemOn(batter, item, THREE, slot); } };
// ---------- the striker between strokes (render only): the call, the response to a wicket, the moves between balls ----------
// The sim stops its tick when a ball is dead, so a stroke or a leave would freeze on its frame: the clips go on in real time from there.
// After a hit with no run the striker calls it, a paw up to his partner, when the ball went in front of square (behind square his
// partner calls). A play and miss: he looks round at the keeper's take (a leave watches the ball by itself). Then one move with his kit (gloves, brow, pads; never the
// same twice running), and he stands. At the next ball he walks back to his mark, and now and then (the first ball, after a wicket or a
// boundary, one ball in four) takes guard, timed so it ends as the backlift starts. Bowled or stumped: a look back at the stumps;
// caught: the slump from the moment it is held; lbw: the slump. Nelson 2026-10-23
const preLeftOf = S => { const p = window.__preRoll; return p && p.S === S && S.phase === 'runup' ? p.left : 0; }; // seconds of the run-up pre-roll still to come
const WALK_BACK = 0.85, MICRO = ['adjust_gloves', 'wipe_brow', 'tap_pads'], bm = { S: null, seq: null, doneT: null, n: 0, full: true, last: null, pos: null, from: null, heading: Math.PI / 2 };
const bClip = { len: n => clipLen(batter, n) - 0.01, ev: (n, e, d) => ((((rigMeta().clips[n] || {}).events || {})[e]) || { time: d }).time };
function batterDone(S) { if (S.phase !== 'done') return 0; if (bm.doneS !== S) { bm.doneS = S; bm.doneT = performance.now(); } return (performance.now() - bm.doneT) / 1000; }
function outReact(S, after) {
  const r = S.result, how = (r && r.how) || ''; if (!(S.phase === 'done' && r && r.out) || /RUN OUT/.test(how)) return null;
  const pick = /BOWLED|STUMPED/.test(how) ? ['bowled_react', 0] : /CAUGHT/.test(how) ? ['caught_react', bClip.ev('caught_react', 'held', 0.9)] : /LBW/.test(how) ? ['dejected', 0] : null;
  return pick && hasClip(batter, pick[0]) ? { clip: pick[0], time: Math.min(bClip.len(pick[0]), pick[1] + after) } : null;
}
function betweenBalls(S, C, sw, clip, time, after) {
  const has = n => hasClip(batter, n), r = S.result, how = (r && r.how) || '', hz = C.hz;
  if (bm.S !== S) { const P = bm.S; bm.S = S; bm.seq = null; bm.n++; bm.full = !P || !P.result || !!P.result.out || P.result.runs >= 4 || bm.n % 4 === 1; }
  if ((r && r.out) || /SIX/.test(how)) return null; // the response (outReact) or the six's celebration
  if (!S.hit && S.phase === 'runup' && !sw && !S.bat.leave) { // the next ball: take guard now and then; else straight into the stance
    const toBack = (S.releaseTick - 0.15 * hz - S.tick) / hz + preLeftOf(S); // the run-up pre-roll (main.js PRE_ROLL) counts too
    return bm.full && toBack > 0 && has('take_guard') ? { clip: 'take_guard', time: Math.max(0, bClip.len('take_guard') - toBack) } : null; // frame 0 is the bat-carry stand
  }
  const hit = !!S.hit, through = !hit && S.phase === 'done' && /^(left|beaten)/.test(how);
  if (!hit && !through) return null;
  if (hit && (S.run.going || S.run.s.start != null)) return null; // running (runBatter)
  const bt = hit ? (S.tick - S.hit.tick) / hz + after : after, base = { clip, time: S.phase === 'done' ? time + after : time };
  if (!bm.seq) { // once per ball: what follows the stroke or the leave
    const L = MICRO.filter(c => has(c) && c !== bm.last), h = ((Math.sin(bm.n * 12.9898) * 43758.5453) % 1 + 1) % 1, micro = L.length ? L[Math.floor(h * L.length)] : null; /* a fixed sequence, not the ball's parity */ bm.last = micro || bm.last;
    const CALL = has('call_no_guard') ? 'call_no_guard' : 'call_no'; // the striker's call starts from the guard the strokes end in (art/scout v5.5): a cross-fade into call_no's square stand put a paw through the belly
    const az = S.launchAz ?? 0, call = hit && !C.nets && !/FOUR/.test(how) && Math.abs(az) < 90 && has(CALL), seq = [];
    if (hit) { const endS = Math.max(0.3, bClip.len(clip) - time + (S.tick - S.hit.tick) / hz); // seconds after contact when the stroke clip ends
      if (call) seq.push({ clip: CALL, at: 0.6 }); if (micro) seq.push({ clip: micro, at: (call ? 0.6 + bClip.len(CALL) : endS) + 0.3 }); }
    else { const rest = Math.max(0, bClip.len(clip) - time), watch = /^beaten/.test(how) && has('watch_through'); // the leave clip watches the ball by itself; a play and miss looks round after it
      if (watch) seq.push({ clip: 'watch_through', at: rest }); if (micro) seq.push({ clip: micro, at: rest + (watch ? bClip.len('watch_through') : 0) + 0.2 }); }
    bm.seq = seq;
  }
  let cur = base; for (const g of bm.seq) if (bt >= g.at) cur = { clip: g.clip, time: Math.min(bClip.len(g.clip), bt - g.at) };
  return cur === base && S.phase !== 'done' ? null : cur;
}
const STANCE_FWD = 0.35, STUMP_CLEAR = 0.12, _sv = new THREE.Vector3();
// footwork steps (mechanics-2): before the swing the A/D shuffle (or the Footwork pad) moves the stance spot across the crease at up to
// 1.9 m/s, and the stance or backlift pose slid with it, feet and all. Now each foot stays planted where it was and steps to where the
// pose puts it once it falls STEP.lag behind: a STEP.dur step with a STEP.lift lift, one foot at a time, never trailing more than
// STEP.reach (Scout's legs reach 0.30 m), by the rig runtime's own two-bone leg IK. The batter faces the bowler side-on, so a step across
// the crease is along his hips, which a side-shuffle clip cannot draw
const STEP = { lag: 0.10, dur: 0.14, lift: 0.04, reach: 0.22 }, _fw = new THREE.Vector3(), _fk = new THREE.Vector3();
function footSteps(R, on, dt) {
  const B = R.bones; if (!B.footL || !B.footR || !R.rt || !R.rt.solveTwoBone) return;
  if (!on) { bm.steps = null; return; } const st = bm.steps || (bm.steps = { L: null, R: null });
  for (const s of ['L', 'R']) { const ft = B['foot' + s], want = ft.getWorldPosition(new THREE.Vector3()), o = st[s === 'L' ? 'R' : 'L']; let f = st[s];
    if (!f) { st[s] = { p: want.clone(), from: null, t: 0 }; continue; }
    if (f.from) { f.t += dt / STEP.dur; const u = Math.min(1, f.t); f.p.copy(f.from).lerp(want, u); f.p.z += Math.sin(Math.PI * u) * STEP.lift; if (u >= 1) { f.from = null; f.p.copy(want); } }
    else { const lag = Math.hypot(f.p.x - want.x, f.p.y - want.y);
      if (lag > STEP.reach) { const k = STEP.reach / lag; f.p.x = want.x + (f.p.x - want.x) * k; f.p.y = want.y + (f.p.y - want.y) * k; } // never stretched past his reach
      if (lag > STEP.lag && (!(o && o.from) || lag > 0.75 * STEP.reach)) { f.from = f.p.clone(); f.t = 0; } } // a quick shuffle: both feet in the air when one is near his reach
    if (f.p.distanceTo(want) < 1e-4) continue; // where the pose has it already
    const pole = B['shin' + s].getWorldPosition(_fk).sub(B['thigh' + s].getWorldPosition(_fw)).clone();
    R.rt.solveTwoBone(B['thigh' + s], B['shin' + s], ft, f.p, pole); } }
// the stroke's pace (Nelson 2026-10-24: "hitting a shot seems to slow down, then play really late"): the backlift (cover_drive's opening)
// rose at 0.6x to 0.35 s and held there until the swing; the stroke clip then jumped to tc - 0.35 and played that over the swing's
// 0.2 s (1.8x), then 1.0x after the contact. Now the backlift reaches its top at the swing the ball asks for (at most the clip's own
// pace), the downswing runs from where the backlift is to the contact frame at one rate, and the follow-through eases back to 1.0x over
// FOLLOW_EASE s. BACKLIFT_TOP: the batting paw's highest point before contact in each clip (clip s; scratch FK of scout_clips_cricket.glb)
const BACKLIFT_TOP = { cover_drive: 0.533, straight: 0.533, ondrive: 0.5, pull: 0.533, cut: 0.533, fdef: 0.467, bdef: 0.267, slog: 0.5, hook: 0.533, bpunch: 0.367, flick: 0.367, glance: 0.5, latecut: 0.667 };
const FOLLOW_EASE = 0.25, SHIFT_MAX = 0.45, SHIFT_SPEED = 3.5; // the follow-through's ease to the clip's pace (s); the most the root moves toward the contact (m, the Smash cap)
const downFrom = (clip, tc) => Math.min(tc - 0.2, Math.max(tc - 0.4, BACKLIFT_TOP[clip] ?? tc - 0.3)); // a downswing of 0.2 to 0.4 s of clip
// how far (m) the batter's feet or bat reach past the line STUMP_CLEAR in front of the stumps, near the stumps (0 when clear). Three's
// y is minus the sim's y, so the batting stumps' face is at y = -stumpsY and the bowler's side is +y
function stumpOverlap(C, clear = STUMP_CLEAR) {
  batter.holder.updateMatrixWorld(true); const lim = -C.stumpsY + clear, band = (C.stumpHalfW || 0.115) + 0.1; let need = 0;
  const test = v => { if (Math.abs(v.x) < band && v.z < 0.8 && v.y < lim) need = Math.max(need, lim - v.y); };
  for (const n of ['footL', 'footR', 'toeL', 'toeR']) { const b = batter.bones[n]; if (b) { b.getWorldPosition(_sv); test(_sv); } }
  if (batter.bat) batter.bat.traverse(o => { if (!o.isMesh) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox;
    for (const px of [bb.min.x, bb.max.x]) for (const py of [bb.min.y, bb.max.y]) for (const pz of [bb.min.z, bb.max.z]) test(_sv.set(px, py, pz).applyMatrix4(o.matrixWorld)); });
  return need;
}
function updateBatter(G, S, C, dt) {
  const b = S.bat, sw = b.swing, hz = C.hz, meta = rigMeta(); let heading = Math.PI / 2; // faces the bowler (world +Y)
  setBat(C.batId || C0.batId);
  // his mark: the old Scout's stance spot, 0.35 m nearer the bowler, so his feet straddle the popping crease (Nelson 2026-10-23: he stood
  // half a metre behind it, 0.36 m from the stumps, and a back-foot stroke took him into them)
  const stance = scout.group.position; let x = stance.x, y = stance.y + STANCE_FWD, clip = 'bat_stance', time = null, contact = null, warp = false, own = false;
  const done = batterDone(S), out = outReact(S, done);
  { const oc = overChat(S); if (oc) { // between overs: the walk to the middle (the bat carried), then the word with his partner (src/overchat.js)
    let c = hasClip(batter, 'idle') ? 'idle' : 'bat_stance', tm = null; const tg = oc.tTalk - CHAT.gloves;
    if (oc.walking) { const rc = runCycle(batter, dt, oc.speed, true); if (rc) { c = rc.clip; tm = rc.time; } } else if (tg >= 0 && hasClip(batter, 'adjust_gloves') && tg < bClip.len('adjust_gloves')) { c = 'adjust_gloves'; tm = tg; }
    placeRabbit(batter, { x: oc.s.x, y: -oc.s.y, z: 0 }, Math.PI / 2); animate(batter, dt, { clip: c, time: tm, look: oc.walking ? null : t3(oc.n.x, oc.n.y, 1.3) });
    bm.pos = null; bm.from = null; bm.posS = null; return; } } // back at his crease in the cut to the overview (no walk from the middle)
  if (bm.blS !== S) { bm.blS = S; bm.bl = 0; } // the backlift's clip time this ball (the downswing starts from it)
  if (out) { const p = batter.holder.position; placeRabbit(batter, { x: p.x, y: p.y, z: 0 }, bm.heading); animate(batter, dt, { clip: out.clip, time: out.time }); { const o2 = stumpOverlap(C, 0.10); if (o2 > 0) { placeRabbit(batter, { x: p.x, y: p.y + o2, z: 0 }, bm.heading); animate(batter, 0, { clip: out.clip, time: out.time }); } } bm.pos = { x: p.x, y: p.y };
    faceMood(batter, dt, 'sad'); window.__batterDbg = { clip: out.clip, time: out.time, cur: batter.cur, tick: S.tick }; return; } // where he stands, running or not
  if (S.hit && S.run && S.run.s && S.run.s.start != null && S.tick >= S.run.s.start && drawRunner(S, C, dt)) { bm.pos = { x: batter.holder.position.x, y: batter.holder.position.y }; bm.heading = runMem.drawYaw ?? runMem.heading; return; } // running between the wickets

  const bs = Sim.batState ? Sim.batState(S) : null; // v32 batting (BATTING.md 3b): the sim's batter. The drawn bat is the sim's bat:
  // the same clip at the same clip time, at the sim's root, the paws moved by the sim's hands (D, weighted as the warp weights it)
  if (bs && !b.leave && !(S.phase === 'done' && !S.hit)) {
    clip = hasClip(batter, bs.clip) ? bs.clip : 'cover_drive'; time = bs.time; x = bs.root[0]; y = -bs.root[1];
    const cm = meta.clips[clip]; if (bs.w > 0 && cm && cm.contact_point_gltf) { placeRabbit(batter, { x, y, z: 0 }, heading); batter.holder.updateMatrixWorld(true); _cp.fromArray(cm.contact_point_gltf); batter.root.localToWorld(_cp);
      contact = _cp.clone().add(new THREE.Vector3(bs.D[0], -bs.D[1], bs.D[2])); warp = true; }
    own = bs.swing; }
  else if (sw) {
    // the clip's clock and its time to contact both run from the tick the swing was applied (BATTING.md 3a): the clock ran from the
    // back-dated start (Sim.swingStart) and the time to contact from sw.tick, so the contact frame came `back` ticks (about 35 ms) before
    // the sim's contact and the bat was in its follow-through when the ball turned (0.67 m from it, median)
    clip = strokeClip(sw, b.hx); const cm = meta.clips[clip], tc = cm.contact_time ?? 0.8, dur = Sim.swingTime(C, sw, b.kit), el = (S.tick - sw.tick) / hz;
    const P = G.predFor(b.hx, sw), cr = P && P.cross; // stand where the clip's own contact point meets the planned contact
    // mechanics X2 (the Smash contactOf pattern): the clip's contact frame lands on the real contact (the hit's tick once it exists, the
    // predicted crossing before), not on the swing's planned end, so a timing error no longer shifts the bat; the warp aims at the contact
    // point, and a play-and-miss is not warped onto the passing ball. No 0.05 s floor on the time to contact (it drew a late swing's
    // contact after the ball had turned): the contact frame is on the hit tick however short the swing
    const cTick = S.hit ? S.hit.tick : cr ? cr.tick : sw.tick + dur * hz, dc = Math.max(1, cTick - sw.tick) / hz, miss = !S.hit && S.tick > cTick + 2;
    // the downswing starts where the backlift was at the swing (its share of the way to the top), at one rate r to the contact frame
    if (bm.swing !== sw) { bm.swing = sw; const top = downFrom(clip, tc), bt = BACKLIFT_TOP.cover_drive; bm.s0 = top * Math.min(1, (bm.bl || 0) / bt); }
    const s0 = Math.min(bm.s0, tc - 0.05), r = (tc - s0) / dc, e = el - dc;
    time = e < 0 ? s0 + r * el : tc + (e < FOLLOW_EASE ? r * e + (1 - r) * e * e / (2 * FOLLOW_EASE) : (r + 1) * FOLLOW_EASE / 2 + (e - FOLLOW_EASE));
    if (Math.abs(time - tc) < 0.25 && !miss) { const hp = S.hitAt; contact = hp ? t3(hp.x, hp.y, hp.z) : cr ? t3(cr.x, cr.y, cr.z ?? S.ball.z) : null; warp = !!contact; }
    // the step to the ball: the root moves toward where the clip's contact point meets the ball over the downswing (it was 78 percent
    // of the way on the stroke's first frame, a 0.25 m jump), at most SHIFT_MAX; the arms' warp reaches the rest
    if (cr && cm.contact_point_gltf) { placeRabbit(batter, stance, heading); batter.holder.updateMatrixWorld(true); _cp.fromArray(cm.contact_point_gltf); batter.root.localToWorld(_cp);
      const tgt = t3(cr.x, cr.y, 0), k = Math.min(1, Math.max(0, (time - s0) / Math.max(0.01, tc - 0.05 - s0))), u = k * k * (3 - 2 * k);
      let sx = tgt.x - _cp.x, sy = tgt.y - _cp.y; const sl = Math.hypot(sx, sy); if (sl > SHIFT_MAX) { sx *= SHIFT_MAX / sl; sy *= SHIFT_MAX / sl; }
      // at most SHIFT_SPEED (an early or late swing plays the downswing fast and the step went with it: 0.14 m in one frame, 9 m/s)
      if (bm.shiftSw !== sw) { bm.shiftSw = sw; bm.shiftAt = [0, 0]; } const wx = sx * u - bm.shiftAt[0], wy = sy * u - bm.shiftAt[1], wl = Math.hypot(wx, wy), cap = SHIFT_SPEED * Math.max(dt, 1 / 240);
      if (wl > cap) { bm.shiftAt[0] += wx * cap / wl; bm.shiftAt[1] += wy * cap / wl; } else { bm.shiftAt[0] += wx; bm.shiftAt[1] += wy; } x += bm.shiftAt[0]; y += bm.shiftAt[1]; }
  } else if (b.leave && hasClip(batter, 'leave')) { const ev = (meta.clips.leave.events || {}).ball_passes || { time: 0.63 }, P = G.predFor(b.hx), pass = P && P.cross ? P.cross.tick : b.leave.tick + 0.5 * hz;
    clip = 'leave'; time = Math.max(0, ev.time + (S.tick - pass) / hz); }
  else if (!S.hit && S.tick >= S.releaseTick - 0.15 * hz && S.phase !== 'done' && !b.leave) { // the backlift as the bowler lets go, at the top when the swing is due
    const P = G.predFor(b.hx), tSw = P && P.cross ? P.cross.tick / hz - (window.__G && window.__G.scheme === 'react' ? Sim.swingTime(C, { react: true }, b.kit) : Sim.swingDur(C, 0.9, b.kit)) : S.releaseTick / hz + 0.35, t0 = S.releaseTick / hz - 0.15, top = BACKLIFT_TOP.cover_drive;
    clip = 'cover_drive'; time = bm.bl = Math.min(top, Math.max(0, S.tick / hz - t0) * Math.min(1, top / Math.max(0.05, tSw - t0))); }
  const after = S.phase === 'done' && reactStart ? (performance.now() - reactStart) / 1000 : 0; // a six: the bat goes up once the stroke has finished
  const mv = betweenBalls(S, C, sw, clip, time, done); if (mv) { clip = mv.clip; time = mv.time; contact = null; warp = false; own = true; }
  // back to his mark at the next ball: a walk (the bat carried) from where the last ball left him (the stroke steps him toward the ball;
  // a run ends him past his crease facing the keeper), turned the way he goes, then round to face the bowler at 6 rad/s; never a jump,
  // a slide or a snap. Farther than 1.5 m (the other end after a run) he is placed as before
  const tl = Math.max(0.05, (S.releaseTick - 0.15 * hz - S.tick) / hz + preLeftOf(S) - 0.25); // he is on his mark and facing the bowler 0.25 s before the backlift, however short the run-up
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), turnTo = (f, h) => { const dh = wrapA(h - f.h), r = Math.max(6, Math.abs(dh) / tl) * dt; f.h += Math.max(-r, Math.min(r, dh)); };
  if (!sw && S.phase === 'runup' && bm.stS === S && bm.st && !bm.from && bm.pos) { const d = Math.hypot(x - bm.st.x, y - bm.st.y); if (d > 0.05 && d < 1.5) bm.from = { x: bm.pos.x, y: bm.pos.y, h: bm.heading }; } // a guard moved in one tick (the demo bot): a few steps to it (the walk below), before the backlift only
  bm.st = !sw && S.phase === 'runup' ? { x, y } : null; bm.stS = S;
  if (bm.posS !== S) { bm.posS = S; const d = bm.pos ? Math.hypot(bm.pos.x - x, bm.pos.y - y) : 0, dh = Math.abs(wrapA(bm.heading - heading));
    bm.from = !sw && bm.pos && d < 1.5 && (d > 0.02 || dh > 0.05) ? { x: bm.pos.x, y: bm.pos.y, h: bm.heading } : null; }
  if (bm.from && !sw && S.phase === 'runup') { const f = bm.from, dx = x - f.x, dy = y - f.y, d = Math.hypot(dx, dy), v = Math.max(WALK_BACK, d / (0.6 * tl)), st = Math.min(d, v * dt); // a walk, a jog when the ball comes soon (on the mark with time left to turn)
    if (d > 0.02) { f.x += dx / d * st; f.y += dy / d * st; turnTo(f, Math.atan2(dy, dx)); const rc = runCycle(batter, dt, v, true); if (rc) { clip = rc.clip; time = rc.time; own = true; contact = null; warp = false; } }
    else { f.x = x; f.y = y; turnTo(f, heading); if (Math.abs(wrapA(f.h - heading)) < 0.03) bm.from = null; }
    x = f.x; y = f.y; heading = f.h; } else bm.from = null;
  const celU = window.__sixesProgress && unlockOf(window.__sixesProgress.wearing('celebrate')), celClip = (celU && celU.clip) || 'celebrate_bat'; // the six celebration from the locker (each unlock names its clip; hasClip below guards a missing one)
  if (after > 0.9 && /SIX/.test((S.result && S.result.how) || '') && hasClip(batter, celClip)) { clip = celClip; time = Math.min(after - 0.9, 1.5); contact = null; warp = false; } // holds between the wave and the lower
  placeRabbit(batter, { x, y, z: 0 }, heading); bm.pos = { x, y }; bm.heading = heading;
  const look = S.phase === 'runup' ? t3(0.6, -C.stumpsY, 1.8) : t3(S.ball.x, S.ball.y, Math.max(0.2, S.ball.z));
  animate(batter, dt, { clip, time, contact, warp, look: sw || own ? null : look }); // his own moves carry their own head
  // never into the wicket (Nelson 2026-10-23: "steps into the wickets which clip"): a foot, a toe or the bat's blade near the stump
  // line must stay STUMP_CLEAR in front of the stumps; if the clip's stride or swing passes it, he moves toward the bowler by that
  // much and the clip is posed again (the contact warp re-aims at the ball)
  // the push is smooth for each ball (a forward press, up at 2.5 m/s, back at 1 m/s), never a jump: a low backlift asks for up to 0.46 m
  if (bm.pushS !== S) { bm.pushS = S; bm.push = 0; }
  const need = stumpOverlap(C), rate = need > bm.push ? 2.5 : 1.0, stepMax = rate * Math.max(dt, 1 / 120); // need: measured where the clip put him, before any push
  bm.push += Math.max(-stepMax, Math.min(stepMax, need - bm.push)); bm.push = Math.max(bm.push, need > 0 ? stumpOverlap(C, 0.10) : 0); // through the stumps themselves: never, not for one frame
  if (bm.push > 0.0005) { y += bm.push; placeRabbit(batter, { x, y, z: 0 }, heading); bm.pos = { x, y }; animate(batter, 0, { clip, time, contact, warp, look: sw || own ? null : look }); }
  if (bm.stepS !== S) { bm.stepS = S; bm.steps = null; } footSteps(batter, !sw && !own && S.phase !== 'done' && (clip === 'bat_stance' || clip === 'cover_drive'), dt); // the stance and the backlift step, never slide
  window.__batterDbg = { clip, time, warp, cur: batter.cur, gram: sw && sw.gram, swingTick: sw && sw.tick, tick: S.tick, stumpPush: +bm.push.toFixed(3) };
  const R0 = S.phase === 'done' && S.result; faceMood(batter, dt, R0 && R0.out ? 'sad' : R0 && R0.runs >= 4 ? 'happy' : S.phase === 'runup' || S.phase === 'flight' ? 'focus' : null);
}
const contactMarker = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.8 })); contactMarker.visible = false; scene.add(contactMarker);
// pose-viewer bat debug: drawn face normal (yellow), sim face normal (green), swing plane (blue disc)
const faceArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.45, 0xffd400, 0.09, 0.05), simArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.6, 0x22dd55, 0.07, 0.035);
const planeDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
const planeRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 64), new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
for (const o of [faceArrow, simArrow, planeDisc, planeRing]) { o.visible = false; o.renderOrder = 5; scene.add(o); }
function placeS(C, shift, root) { if (!scout) return; placeScout(scout, C, shift, root); if (scoutShadow) scoutShadow.position.set(scout.group.position.x, scout.group.position.y, 0.02); }

// ---------- live game -> anim input ----------
let beatS = null, beatT0 = 0; // renderer-local (never written into the sim)
const springSt = { reset: true }; let springBall = null;
const runV = { t: null, p: 0, v: 0, S: null }; // v23 run-velocity estimate (live track lags the sim tick)
// the runners now: the sim records the run every 8 ticks (30 a second), so at the live end of the track the last key is up to 8 ticks
// old and a 60 fps frame would hold it for two frames (a stop-go walk). Carry both runners on from the last key at the speed of the last
// two keys (at most 8 ticks), and report that speed
function runnerNow(S, tick, hz) {
  if (S.phase === 'hit' && S.run) { const R = S.run; return { s: R.s.p, n: R.n.p, sv: R.s.v, nv: R.n.v, sState: R.s.state, nState: R.n.state, L: R.L, end: false, live: true }; } // v31: the run is live
  const R = Sim.runnerAt(S, tick), T = S.run.track; if (!R || T.length < 2) return R;
  const a = T[T.length - 2], b = T[T.length - 1], ahead = tick - b[0];
  if (S.phase === 'done' && ahead > 0) return Object.assign({}, R, { sv: 0, nv: 0 }); // past the end of the track: they have stopped (runnerAt keeps the last pair's speed)
  if (S.phase === 'done' || ahead <= 0 || ahead > 8) return R;
  const dtk = (b[0] - a[0]) / hz, sv = (b[1] - a[1]) / dtk, nv = (b[2] - a[2]) / dtk;
  return Object.assign({}, R, { s: b[1] + sv * ahead / hz, n: b[2] + nv * ahead / hz, sv, nv, live: true });
}
function runVel(R, t, S) { if (runV.S !== S) { runV.S = S; runV.t = null; runV.v = 0; }   if (runV.t == null) { runV.t = t; runV.p = R.s; return (runV.v = R.sv); } // finite difference of the runner position (R.sv is 0 at the live end of the track)
  if (t > runV.t + 1e-6) { const v = (R.s - runV.p) / (t - runV.t); runV.v += (v - runV.v) * Math.min(1, (t - runV.t) / 0.06); runV.t = t; runV.p = R.s; } return runV.v; }
let reactStart = null, lastPhase = null, lastBallId = null, lastT = performance.now();
function liveInput(G, C) {
  const S = G.S, hz = C.hz, sw = S.bat.swing, hx = S.bat.hx; const P = G.predFor(hx, sw);
  // v18: the drawn contact uses the sim's own contact geometry (plane incl. grammar cuts + cramped front-foot cross-bat, bat's sweet height, face)
  const errC = sw && P.cross ? P.cross.tick / hz - (Sim.swingStart(sw) / hz + Sim.swingTime(C, sw, S.bat.kit)) : 0;
  const geom = sw && P.cross ? Sim.contactGeom(C, hx, S.bat.shift, sw, S.bat.kit, { x: P.cross.x, z: P.cross.z, vx: 0, vy: S.d.vy0 }, errC, S.d.bowler) : null;
  const cpt = sw ? contactPoint(C, Sim.planeDist(C, hx), hx, S.bat.shift, sw.ax, sw.ay, P.cross ? P.cross.z : 0.5, geom) : null, contactSim = cpt && cpt.sim;
  if (S !== lastBallId) { lastBallId = S; reactStart = null; scout.first = true; }
  // v18 sim-driven running: replay the sim's runner track (it runs on past the gather to the throw's arrival) on the same visual clock as the fielders
  const hasRun = S.hit && S.run && S.run.track && S.run.track.length && S.run.s.start != null;
  if (hasRun) { const tick = S.phase === 'done' ? S.tick + (window.__runPost || 0) * hz : S.tick, R = runnerNow(S, tick, hz); window.__runNow = R;
    if (!reactStart) reactStart = performance.now(); const L = R.L; // v23: while the run is live the track's last key is behind the sim tick (runnerAt reports sv = 0); estimate v from the position history
    const rv = runVel(R, tick / hz, S), home = R.end && Math.abs(rv) < 0.2;
    return finishInput({ type: 'run', t: (tick - S.run.s.start) / hz, sim: { p: R.s, v: rv, state: R.sState, L, home } }); }
  window.__runNow = null;
  // v19 reactions + feel: admire a middled drive while it races away; grimace at a play-and-miss; edges make the blade buzz
  const tSinceHit = S.hit ? (S.tick - S.hit.tick) / hz : 0, Dg = S.debug || {};
  const buzz = S.hit && Dg.contact === 'EDGE' ? Math.max(0, 1 - tSinceHit / 0.3) : 0;
  if (S.phase !== 'done' && S.hit && Dg.contact === 'SWEET' && (Dg.exitSpeed || 0) > 24 && /drive|punch/.test(Dg.shot || '')) return finishInput({ type: 'admire', t: Math.max(0, tSinceHit - 0.45) }, buzz);
  const pj = !S.hit && S.ball.y < C.stumpsY ? Sim.projectToStumps(C, S.ball) : null, toStumps = pj && Math.abs(pj.x) < C.stumpHalfW + C.ballR && pj.z < C.stumpH; // v19 fix: a ball on its way into the stumps is bowled, not a play-and-miss
  if (sw && !S.hit && !S.bat.leave && !toStumps && S.ball.y > C.stumpsY - 0.25 && !(S.result && S.result.out)) { if (beatS !== S) { beatS = S; beatT0 = performance.now(); } return finishInput({ type: 'beaten', t: (performance.now() - beatT0) / 1000 }, 0); }
  let react = null; if (S.phase === 'done') { if (!reactStart) reactStart = performance.now(); const tr = (performance.now() - reactStart) / 1000; const r = S.result;
    react = { type: r.out ? 'out' : r.runs === 6 ? 'six' : (S.hit && r.runs > 0) ? 'run' : 'none', t: tr }; if (react.type === 'none') react = null; }
  return finishInput(react, buzz);
  // v26 shuffle velocity (A/D steps) for the stepping feet: smoothed d(hz)/dt per sim tick
  if (hzTrack.S !== S || S.tick < hzTrack.tick) { hzTrack.S = S; hzTrack.tick = S.tick; hzTrack.hz = S.bat.hz || 0; hzTrack.v = 0; }
  else if (S.tick > hzTrack.tick) { const dt = (S.tick - hzTrack.tick) / hz, v = ((S.bat.hz || 0) - hzTrack.hz) / dt; hzTrack.v += (v - hzTrack.v) * Math.min(1, dt * 12); hzTrack.tick = S.tick; hzTrack.hz = S.bat.hz || 0; }
  function finishInput(react, buzz = 0) { return { buzz, C, t: S.tick / hz, tB: S.releaseTick / hz, hx, hz: S.bat.hz, hzVel: hzTrack.v, shift: S.bat.shift, cross: P.cross ? { t: P.cross.tick / hz, z: P.cross.z } : null,
    swing: sw ? { t: Sim.swingStart(sw) / hz, dur: Sim.swingTime(C, sw, S.bat.kit), ax: sw.ax, ay: sw.ay, speed: sw.speed, loft: sw.loft, gram: sw.gram, open: sw.open, plane: geom && geom.plane } : null, leave: S.bat.leave ? { t: S.bat.leave.tick / hz } : null, open: S.bat.open, contactSim, contactD: cpt && cpt.d, react, ballZ: P.cross ? P.cross.z : 0.4, aimPreview: G.aimW || null,
    face: geom ? geom.face : null }; }
}
function classifyHoriz(C, hx, ax, ay) { const d = Math.abs(Math.atan2(ax, -ay) * 180 / Math.PI); return hx <= C.horizMaxHx && d >= C.horiz.minAngleDeg + Math.max(0, hx) * C.horizHxPenaltyDeg; }

// ---------- pose viewer (P) ----------
// v27.1: on the shared rig it plays the game's batting clips on Scout (N or ] next clip, [ next angle), the clip's contact point in yellow
const VIEW_CLIPS = ['bat_stance', 'fdef', 'bdef', 'straight', 'cover_drive', 'ondrive', 'flick', 'glance', 'bpunch', 'cut', 'latecut', 'pull', 'hook', 'slog', 'leave', 'celebrate_bat', 'run_bat'];
function viewerClip() { const L = VIEW_CLIPS.filter(c => batter && hasClip(batter, c)); return L.length ? L[viewer.i % L.length] : 'idle'; }
function viewerRig(C, dt) {
  const clip = viewerClip(), cm = rigMeta().clips[clip] || {}, len = clipLen(batter, clip), t = viewer.fixedT !== null && viewer.fixedT[0] !== 'c' ? Math.min(len, +viewer.fixedT) : ((performance.now() - viewer.t0) / 1000 * viewer.speed) % len;
  setBat(C.batId || C0.batId); placeRabbit(batter, scout.group.position, Math.PI / 2); animate(batter, dt, { clip, time: t, look: t3(0.5, -C.stumpsY, 1.8) });
  if (cm.contact_point_gltf) { batter.holder.updateMatrixWorld(true); _cp.fromArray(cm.contact_point_gltf); batter.root.localToWorld(_cp); contactMarker.position.copy(_cp); contactMarker.visible = true; } else contactMarker.visible = false;
  return { clip, t, len, tc: cm.contact_time };
}
const VIEW = [ ['fdef', 1, 0.05, -1, 0.08, 0, 0.5], ['straight', 1, 0, -1, 0.85, 0, 0.45], ['cover', 1, 0.6, -0.8, 0.85, 0, 0.45], ['ondrive', 1, -0.35, -0.94, 0.85, 0, 0.45], ['flick', 0.8, -0.92, -0.4, 0.7, 0, 0.4],
  ['loft', 1, 0.05, -1, 1, 1, 0.45], ['bdef', -1, 0.05, -1, 0.08, 0, 0.95], ['bpunch', -1, 0.3, -0.95, 0.65, 0, 0.9], ['cut', -1, 1, 0.1, 0.85, 0, 0.95], ['latecut', -1, 0.8, 0.6, 0.6, 0, 0.85], ['fcut', 0.6, 1, 0.1, 0.8, 0, 0.55],
  ['pull', -1, -0.95, -0.3, 0.9, 0, 1.15], ['hook', -1, -0.9, -0.1, 0.9, 0, 1.55], ['leave', 1, 0, -1, 0, 0, 0.8] ];
const ANGLES = [['broadcast front-on (behind bowler\'s arm)', [0.9, -53, 4.4], 4.2], ['side-on (point)', [6.4, -0.3, 1.5]], ['front (bowler)', [0.3, -6.8, 1.6]], ['behind', [0.6, 6.8, 2.0]], ['square leg', [-6.4, 0.3, 1.5]]];
const label = document.createElement('div'); label.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);color:#fff;font:600 15px system-ui;background:rgba(0,0,0,.55);padding:6px 12px;border-radius:6px;display:none;text-align:center;pointer-events:none;z-index:25'; document.body.appendChild(label);
const viewer = { on: url.has('viewer'), i: 0, a: +(url.get('vangle') || 0), t0: performance.now(), fixedT: url.has('vt') ? url.get('vt') : null, speed: 0.3 };
if (url.has('viewer')) { const k = VIEW.findIndex(v => v[0] === url.get('viewer')), kc = VIEW_CLIPS.indexOf(url.get('viewer')); if (k >= 0) viewer.i = k; if (kc >= 0) viewer.i = kc; } // a rig clip name (cover_drive) or an old shot name
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (k === 'p') { viewer.on = !viewer.on; viewer.t0 = performance.now(); }
  if (viewer.on && (k === ']' || k === 'n')) { viewer.i = (viewer.i + 1) % VIEW.length; viewer.t0 = performance.now(); } if (viewer.on && k === '[') { viewer.a = (viewer.a + 1) % ANGLES.length; } });
function viewerInput(C) { const [name, hx, ax, ay, speed, loft, bz] = VIEW[viewer.i]; const tB = C.runupS, st = C.runupS + 0.5, dur = Sim.swingDur(C, Math.max(0.05, speed)); const total = st + dur + 1.1;
  let t = viewer.fixedT !== null ? (viewer.fixedT[0] === 'c' ? st + dur + (+viewer.fixedT.slice(1) || 0) : +viewer.fixedT) : ((performance.now() - viewer.t0) / 1000 * viewer.speed); if (viewer.fixedT === null && t > total) { viewer.t0 = performance.now(); t = 0; viewer.a = (viewer.a + 1) % ANGLES.length; if (viewer.a === 0) viewer.i = (viewer.i + 1) % VIEW.length; }
  const leave = name === 'leave', gram = { fdef: 'fdef', bdef: 'bdef', cut: 'cut', latecut: 'latecut', fcut: 'fcut' }[name] || null, sw0 = { ax, ay, speed, loft, gram };
  const geom = leave ? null : Sim.contactGeom(C, hx, 0, sw0, Sim.batKit(C), { x: C.batX, z: bz, vx: 0, vy: 30 }, 0);
  const cpt = leave ? null : contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz, geom), contactSim = cpt && cpt.sim;
  return { C, t, tB, hx, hz: 0, shift: 0, cross: { t: st + dur, z: bz }, swing: leave ? null : { t: st, dur, ax, ay, speed, loft, gram, plane: geom.plane }, contactSim, contactD: cpt && cpt.d, react: null, ballZ: bz, face: geom ? geom.face : null, _name: name, _total: total };
}

// v24 perf: fielder rabbits are skinned meshes with frustumCulled = false (skinned bounds), plus a full skinned outline copy each.
// Per frame: skip fielders outside the view frustum, and drop the outline pass where a fielder is under 44 px tall (it is under a pixel wide).
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere(new THREE.Vector3(), 1.4); let _olCache = null; window.__lodStats = { culled: 0, noOutline: 0 };
function lodFielders() { if (!fieldDir || !fieldDir.team) return; if (!_olCache) _olCache = fieldDir.team.map(f => { const ol = [], root = f.rig ? f.rig.holder : f.group; root.traverse(o => { if (o !== root && o.material && !Array.isArray(o.material) && o.material.side === THREE.BackSide) ol.push(o); }); return ol; }); // only the outlines of the body that draws: the rig's hulls. The old rabbit's hidden outline (frozen at the ground's centre) stays hidden: Nelson's grey ghost rabbit (2026-10-23)
  camera.updateMatrixWorld(); _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); let cu = 0, no = 0;
  fieldDir.team.forEach((f, i) => { const g = f.group; if (!g.visible) return; _sph.center.set(g.position.x, g.position.y, g.position.z + 0.8);
    if (!_fr.intersectsSphere(_sph)) { g.visible = false; cu++; return; } const far = (glc.clientHeight || innerHeight) * 1.4 / (2 * camera.position.distanceTo(_sph.center) * Math.tan(camera.fov * Math.PI / 360)) < 44; /* under 44 px tall on screen (30 m in the batting view, as before); the wide views after a shot drew outlines on 20 px fielders and a phone went to 48 draw calls (budget 47) */ for (const o of _olCache[i]) o.visible = !far; if (far) no++; });
  window.__lodStats.culled = cu; window.__lodStats.noOutline = no; }
function applyFmt(vid) { if (fmtApplied === vid || !bowlerDir || !castDir) return; fmtApplied = vid; const F = getFormat(vid); bowlerDir.setFormat(F); castDir.setFormat(F); setKit(scene, F.kit.fielder); const spec = cricketBallFor(GROUND_OF[vid] || 'mcg', F.format); ball.material.dispose(); ball.material = cricketBallMaterial(THREE, spec); ballDeco.setOutline(CRICKET_BALL[spec.colour === 'white' ? 'white' : 'red'].outline); }
// is a rabbit between the camera and the ball? Each drawn rig as an upright capsule (0 to 2.2 m, radius 0.45 m) against the sight line, Z-up world
const _bb = { h: new THREE.Vector3() };
function ballBlocked() { const c = camera.position, b = ball.position, dx = b.x - c.x, dy = b.y - c.y, dz = b.z - c.z, L2 = dx * dx + dy * dy, L = Math.sqrt(L2 + dz * dz); if (L < 0.3 || L2 < 1e-9) return false;
  for (const R of window.__rigs || []) { let vis = true; for (let o = R.holder; o; o = o.parent) if (!o.visible) { vis = false; break; } if (!vis) continue;
    const h = R.holder.getWorldPosition(_bb.h), t = Math.max(0, Math.min(1, ((h.x - c.x) * dx + (h.y - c.y) * dy) / L2)); if (t * L > L - 0.2) continue; // in front of the ball, not behind it
    const px = c.x + dx * t - h.x, py = c.y + dy * t - h.y, z = c.z + dz * t; if (px * px + py * py < 0.45 * 0.45 && z > 0 && z < 2.2) return true; }
  return false; }
// ---------- frame ----------
window.__render3d = (G, cam, C) => {
  if (!scout || !fieldDir || !castDir) return;
  const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; G.viewer = viewer.on;
  if (venueBuilt !== (G.venue || C0.defaultVenue) || qualityBuilt !== stadiumQuality) buildWorld(C, G.venue || C0.defaultVenue);
  const S = G.S; let inp, look;
  if (viewer.on) { inp = viewerInput(C); }
  else inp = liveInput(G, C);
  if (S !== springBall) { springBall = S; springSt.reset = true; } const fr = springFrame(springSt, computeFrame(inp), dt); // v23: critically damped blend over keyframe/shot/state switches (pinned exact at contact)
  placeS(C, inp.shift, fr.root);
  if (viewer.on) { let A = ANGLES[viewer.a]; const r = rootSim(C, 0); if (url.has('vcam')) { const [az, h, d, fv] = url.get('vcam').split(',').map(Number), ar = az * Math.PI / 180; A = [`custom az ${az}°`, [Math.sin(ar) * d, -Math.cos(ar) * d, h], fv]; } camera.position.copy(t3(r.x + A[1][0], r.y + A[1][1], A[1][2])); camera.fov = A[2] || 40; camera.lookAt(t3(r.x + 0.25, r.y - 0.35, 0.95)); camera.updateProjectionMatrix();
    contactMarker.visible = !!inp.contactSim; if (inp.contactSim) contactMarker.position.copy(t3(...inp.contactSim));
    label.style.display = 'block'; if (batter) { const c = viewerClip(), cm = rigMeta().clips[c] || {}; label.innerHTML = `POSE VIEWER (P to exit): <b>${c}</b> on the Scout rig · ${ANGLES[viewer.a][0]} · slow ${viewer.speed}x${cm.contact_time != null ? ` · contact ${cm.contact_time.toFixed(2)} s` : ''}<br><span style="font-weight:400;font-size:12px">N or ] next clip · [ next angle</span>`; } else label.innerHTML = `POSE VIEWER (P to exit): <b>${inp._name === 'loft' ? 'lofted straight drive' : FAMILY_LABEL[fr.fam] || fr.fam}</b> · ${A[0]} · ${fr.phase} · t=${inp.t.toFixed(2)}s<br><span style="font-weight:400;font-size:12px">N / ] next shot · [ next angle · slow ${viewer.speed}×</span>`;
    look = (inp.swing && inp.t > inp.swing.t - 0.1 && inp.contactSim) ? t3(...inp.contactSim) : t3(0.5, -C.stumpsY, 2.1); } // watch the bowler's hand, then the ball onto the bat
  else { label.style.display = 'none'; contactMarker.visible = false; const p = cam.eye, q = cam.tgt; camera.position.copy(t3(p[0], p[1], p[2])); camera.fov = cam.fov; camera.up.set(...((window.__PRESETS && window.__PRESETS[G.camIdx] && window.__PRESETS[G.camIdx].top) ? [0, 1, 0] : [0, 0, 1])); camera.lookAt(t3(q[0], q[1], q[2])); camera.updateProjectionMatrix();
    look = (S.phase === 'flight' || S.phase === 'runup') ? t3(S.ball.x, S.ball.y, S.ball.z) : (inp.contactSim ? t3(...inp.contactSim) : t3(S.ball.x, S.ball.y, S.ball.z)); }
  if (batter && !viewer.on) { scout.group.visible = false; batter.holder.visible = true; updateBatter(G, S, C, dt); if (scoutShadow && batter.bones.hips) { batter.bones.hips.getWorldPosition(_shv); scoutShadow.position.set(_shv.x, _shv.y, 0.02); } } // the shared rig; Scout's shadow under the rig's hips (the old Scout it followed stays at the crease when the rig runs)
  else if (batter && viewer.on) { scout.group.visible = false; batter.holder.visible = true; viewerRig(C, dt); } // v27.1 the pose viewer shows the same rig and clips as the game
  else { scout.group.visible = true; if (batter) batter.holder.visible = false; if (scout.hero) idlePre(scout, fr, S, C); applyFrame(scout, fr, dt, look); if (scout.hero) idlePost(scout, fr, S, C, dt); } // v24 character layer (scout_idle.js)
  const dbg = viewer.on && !batter && !url.has('nodbg'); /* the swing plane and face arrows belong to the old rabbit's frame */ for (const o of [faceArrow, simArrow, planeDisc, planeRing]) o.visible = false;
  if (dbg && fr.contactBat) { const gq = scout.group.quaternion, toW = v => v.clone().applyQuaternion(gq).add(scout.group.position);
    const strike = new THREE.Vector3(0, -fr.contactBat.d, 0).applyQuaternion(fr.bat.q).add(fr.bat.H), sW = toW(strike), nW = fr.faceN.clone().applyQuaternion(gq);
    faceArrow.position.copy(sW); faceArrow.setDirection(nW); faceArrow.visible = true;
    if (fr.simFaceN) { simArrow.position.copy(toW(fr.contactL)); simArrow.setDirection(fr.simFaceN.clone().applyQuaternion(gq)); simArrow.visible = true; }
    const pl = fr.plane; for (const o of [planeDisc, planeRing]) { o.position.copy(toW(pl.pivot)); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pl.A.clone().applyQuaternion(gq)); o.scale.setScalar(pl.r + 0.05); o.visible = true; }
    const errDeg = fr.simFaceN ? fr.faceN.angleTo(fr.simFaceN) * 180 / Math.PI : 0, az = v => (Math.atan2(v.z, v.x) * 180 / Math.PI).toFixed(1), el = v => (Math.asin(Math.max(-1, Math.min(1, v.y))) * 180 / Math.PI).toFixed(1);
    label.innerHTML += `<br><span style="font-weight:400;font-size:12px"><span style="color:#ffd400">■ bat face</span> az ${az(fr.faceN)}° el ${el(fr.faceN)}° · <span style="color:#22dd55">■ sim face</span> az ${fr.simFaceN ? az(fr.simFaceN) : '-'}° el ${fr.simFaceN ? el(fr.simFaceN) : '-'}° · Δ ${errDeg.toFixed(2)}° · <span style="color:#3aa0ff">■ swing plane</span></span>`; }
  // fielders, bowler, ball (hidden in viewer)
  { const k = live0 => live0 ? dt * (C.timeScale || 0) * (window.__timeFx ?? 1) * (G.slow ? 0.25 : 1) : 0; if (S.phase === 'done') window.__runPost = (window.__runPostS === S ? window.__runPost : 0) + k(!viewer.on); else window.__runPost = 0; window.__runPostS = S; }
  const live = !viewer.on; const NETS = !!C.nets; const fo = NETS ? (fieldDir.team.forEach(f => { f.group.visible = false; if (f.shadow) f.shadow.visible = false; }), {}) : fieldDir.update(S, C, live ? dt * (C.timeScale || 0) * (window.__timeFx ?? 1) * (G.slow ? 0.25 : 1) : 0, { live, hideBehind: (G.camIdx || 0) <= 1 && !(window.__CAM && window.__CAM.keeper) /* the keeper view (main.js) stands behind them */, post: window.__FIELD_POST, dtVis: window.__FIELD_DT });
  castDir.update(S, C, live ? dt * (C.timeScale || 0) * (window.__timeFx ?? 1) * (G.slow ? 0.25 : 1) : 0, { live, hideBehind: (G.camIdx || 0) <= 1, post: window.__FIELD_POST, run: window.__runNow, nets: NETS, umpire: !!window.__netsUmpire, dtReal: live ? dt : 0 });
  if (NETS) { // v20 nets: no fielders, no non-striker or square-leg umpire; bowler's-end umpire optional; bowling machine or rabbit bowler
    const hide = o => { if (o && o.group) o.group.visible = false; }; hide(castDir.ns); hide(castDir.umpSq); if (!window.__netsUmpire) hide(castDir.umpBowl);
  }
  const vid = G.venue || C0.defaultVenue; applyFmt(vid);
  const bfr = bowlerDir.update(S, C, live ? dt * (C.timeScale || 0) * (window.__timeFx ?? 1) * (G.slow ? 0.25 : 1) : 0, live && !(NETS && window.__netsMachine !== false), window.__BOWLER_KIND, window.__BOWLER_TR); window.__bowlerPhase = bfr && bfr.phase; if (window.__netsSetMachine) window.__netsSetMachine(NETS && window.__netsMachine !== false);
  const showBall = live && (S.phase !== 'runup' || S.tick >= S.releaseTick); ball.visible = ballShadow.visible = showBall; ballTrail.visible = showBall && (S.phase === 'flight' || S.phase === 'hit');
  if (showBall) { ball.position.copy(fo.ballOverride || t3(S.ball.x, S.ball.y, Math.max(C.ballR, S.ball.z)));
    // spin the seam (presentation only): backspin for pace, side spin by the wrist for spin, over-spin along the flight after the bat
    { const B = S.ball, sp = Math.hypot(B.vx, B.vy, B.vz) || 1, rd = readOf(C, S);
      if (rd && !S.hit) { if (seamS !== S) { seamS = S; ball.quaternion.setFromUnitVectors(_Y, seamN(rd, S.d)); } if (rd === 'wrist') spinMesh(ball, 0, Math.sign(S.d.turn || 1), 0, dt * 18); else { const n = seamN(rd, S.d); spinMesh(ball, -n.x, -n.y, -n.z, dt * 20); } }
      else if (S.hit) spinMesh(ball, B.vy / sp, B.vx / sp, 0, dt * 15); else if (S.d.kind === 'pace') spinMesh(ball, -1, 0, 0, dt * 20); else spinMesh(ball, 0, Math.sign(S.d.tell.wrist || 1), 0, dt * 18); }
    ball.scale.setScalar(BALL_VIS); ballDeco.setResolution((glc.clientWidth || innerWidth) * renderer.getPixelRatio(), (glc.clientHeight || innerHeight) * renderer.getPixelRatio()); { const kH = ballMinSize(ball, camera, glc.clientHeight || innerHeight, C.ballR * BALL_VIS); ball.scale.multiplyScalar(Math.max(Math.sqrt(kH), kH * BALL_FLOOR_PX / 6)); } // the soft floor (the square root of the 6 px floor's scale), but never under BALL_FLOOR_PX: in the wide views after a shot the ball was 2 px (camera QA, 2026-10-29)
    // stronger contact shadow: larger & darker when ball is low so height reads against grass
    ballShadow.position.set(ball.position.x, ball.position.y, 0.02); const h = Math.max(0, S.ball.z); ballShadow.scale.setScalar(1.15 + h * 0.22); ballShadow.material.opacity = Math.max(0.28, 0.92 - h * 0.16);
    if (S.phase === 'flight' || S.phase === 'hit') { trailBuf.push(ball.position.x, ball.position.y, ball.position.z); while (trailBuf.length > trailN * 3) { trailBuf.shift(); trailBuf.shift(); trailBuf.shift(); }
      const pos = ballTrail.geometry.attributes.position.array; pos.fill(0); for (let i = 0; i < trailBuf.length; i++) pos[i] = trailBuf[i]; // pad remainder with last
      if (trailBuf.length >= 3) { const lx = trailBuf[trailBuf.length - 3], ly = trailBuf[trailBuf.length - 2], lz = trailBuf[trailBuf.length - 1]; for (let i = trailBuf.length; i < trailN * 3; i += 3) { pos[i] = lx; pos[i + 1] = ly; pos[i + 2] = lz; } }
      ballTrail.geometry.attributes.position.needsUpdate = true; ballTrail.material.opacity = 0.2 + 0.35 * Math.min(1, trailBuf.length / (trailN * 3)); }
    else trailBuf.length = 0;
  } else trailBuf.length = 0;
  // v16 bowled clatter: presentation-only stump/bail rigid bodies + hit-stop time curve (sim already finished, deterministic)
  if (scout) setBatLivery(THREE, scout, C.batId || C0.batId); if (scout && scout.hero) setKitBrand(scout, C.batId || C0.batId);
  const sfx = stumps.update(S, C, dt, live); if (sfx.ball && showBall) { ball.position.copy(t3(...sfx.ball)); ballShadow.position.set(ball.position.x, ball.position.y, 0.02); }
  window.__timeFx = sfx.ts;
  if (venue3) { venueCam.fov = camera.fov; venueCam.aspect = camera.aspect; venueCam.near = camera.near; venueCam.far = camera.far; venueCam.updateProjectionMatrix();
    camera.updateMatrixWorld(); venueCam.position.copy(camera.position).applyQuaternion(Q_YUP); venueCam.quaternion.copy(Q_YUP).multiply(camera.quaternion); venueCam.updateMatrixWorld();
    venue3.update(dt, { now, camera: venueCam, W: glc.clientWidth || innerWidth, H: glc.clientHeight || innerHeight });
    keyMirror.position.copy(keyLight.position).applyQuaternion(Q_ZUP); keyMirror.color.copy(keyLight.color); keyMirror.intensity = keyLight.intensity;
    const sc = C.nets ? 'NETS\nPRACTICE' : `SCOUT XI  ${G.runs}/${G.wkts}\n${Math.floor(G.ball / 6)}.${G.ball % 6} OVERS`; if (sc !== venue3._score) { venue3._score = sc; venue3.updateScoreboard(sc); }
    if (S.phase === 'done' && S.result && venue3._cheer !== S) { venue3._cheer = S; const how = S.result.how || '', at = S.ball ? [S.ball.x, S.ball.y] : null; /* the crowd (venue3d.js cheer): a six brings the seats up and the cards out, a four the cards, a wicket a roar */
      if (/SIX/.test(how)) venue3.cheer(1.25, { kind: 'six', at }); else if (/FOUR/.test(how)) venue3.cheer(0.95, { kind: 'four', at }); else if (S.result.out && !C.nets) venue3.cheer(0.85, { kind: 'wicket', at }); else if (!C.nets && (S.result.runs || 0) >= 2) venue3.cheer(0.45, { at }); } }
  else if (window.__netsFade) window.__netsFade(camera);
  if (!NETS) lodFielders();
  if (PHONE) { const on = showBall && ballBlocked(); for (const m of xrayShells) m.visible = on; } // the x-ray only while a rabbit hides the ball
  renderer.info.autoReset = false; renderer.info.reset(); // count both passes (__r3info is the whole frame)
  syncBlobs();
  if (venue3) { renderer.render(venueScene, venueCam); renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true; }
  else renderer.render(scene, camera);
  window.__lastFrame = { fam: fr.fam, phase: fr.phase };
};
window.SCOUT_3D_READY = false;
function rewarm() { for (const k in warmed) delete warmed[k]; if (!stadiumBusy && venueBuilt) warmVenue(venueBuilt, qualityBuilt); } // actors arrived: compile their shaders too
// the shared Scout rig and the old rabbit assets load together; the old rabbits stay as the fallback if the rig cannot load
const rigLoad = loadRig('assets/scout/').catch(e => console.warn('[scout] shared rig not loaded, old rabbits only', e));
// the ground is built here, not on the first frame: a page that loads unseen (a background tab, a hidden or zero-size window) runs no
// frames, and the ground then waited for the player to look (the in-app browser pane stalled for a minute). The warm-up runs on timers
const boot = () => rigLoad.then(() => { bootActors(); if (venueBuilt) rewarm(); else { const Cn = window.__getC ? window.__getC() : C0; buildWorld(Cn, (window.__G && window.__G.venue) || C0.defaultVenue); } window.SCOUT_3D_READY = true; });
loadScoutAssets('').then(boot).catch(err => { if (!String(err && err.message).startsWith('procedural default')) console.warn('[scout] glTF load failed, procedural fallback', err); boot(); });
