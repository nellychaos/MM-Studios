// Scout Kick: the view. three.js renders the full pitch and both sides, plays the moment live (runs and the defensive shift come
// from KickMoments), takes the aimed ball (a pull back: direction, power, curve, type) and plays back the sim's ball path, then shows the coach's read: every option's lane and
// value, the one taken, and the decision and execution scores. Nothing here changes a result; the rules decide from the stored lines.
import * as THREE from 'three';
import { GLTFLoader } from '../golf/assets/vendor/three-0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../core/vendor/meshopt_decoder.module.js';
import { initGfx } from './gfx.js';
const SIM = window.KickSim, RU = window.KickRules, G = window.KickMoments, CORE = window.MMStudios, $ = id => document.getElementById(id);
const lite = /[?&]lowfx=1/.test(location.search);
// ---- renderer, scene, light ----
const R3 = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: 'high-performance' }); R3.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : 2));
R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap; R3.toneMapping = THREE.ACESFilmicToneMapping; R3.toneMappingExposure = 1.0; $('stage').appendChild(R3.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.1, 900);
const SKY = new THREE.Color('#c9d3d8'); scene.background = SKY; scene.fog = new THREE.Fog(SKY, 80, 300);
scene.add(new THREE.HemisphereLight('#dfe7ec', '#46603a', 1.15));
const sun = new THREE.DirectionalLight('#fff1dc', 2.1); sun.position.set(-30, 45, -20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.userData.follow = true;
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 }); sun.shadow.bias = -0.0004; scene.add(sun, sun.target);
// ---- the pitch: the full 68 x 105, mown stripes and lines drawn into one canvas (goal line z = 0, our own goal at z = -105) ----
function pitchTex() {
  const W = 1400, H = 2160, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), sx = W / 68, sz = H / 105;
  for (let i = 0; i < 21; i++) { g.fillStyle = i % 2 ? '#4f7a36' : '#5a8a3c'; g.fillRect(0, i * 5 * sz, W, 5 * sz + 1); }
  const img = g.getImageData(0, 0, W, H), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n * .6; } g.putImageData(img, 0, 0);
  const X = x => (x + 34) * sx, Z = z => -z * sz;
  const wear = (x, z, r, a) => { const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * sx); gr.addColorStop(0, `rgba(120,104,70,${a})`); gr.addColorStop(1, 'rgba(120,104,70,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  wear(0, -1, 4, .45); wear(0, -11, 1.6, .3); wear(0, -104, 4, .4); wear(0, -52.5, 3, .2);
  g.strokeStyle = 'rgba(245,245,238,.92)'; g.lineWidth = 0.12 * sx; const L = (x0, z0, x1, z1) => { g.beginPath(); g.moveTo(X(x0), Z(z0)); g.lineTo(X(x1), Z(z1)); g.stroke(); };
  g.strokeRect(X(-33.9), Z(-.05), 67.8 * sx, 104.9 * sz); L(-34, -52.5, 34, -52.5); g.beginPath(); g.arc(X(0), Z(-52.5), 9.15 * sx, 0, 7); g.stroke();
  for (const e of [1, -1]) { const z0 = e > 0 ? 0 : -105, zz = z => z0 - e * z;
    g.strokeRect(X(-20.16), Math.min(Z(zz(0)), Z(zz(16.5))), 40.32 * sx, 16.5 * sz); g.strokeRect(X(-9.16), Math.min(Z(zz(0)), Z(zz(5.5))), 18.32 * sx, 5.5 * sz);
    g.beginPath(); if (e > 0) g.arc(X(0), Z(-11), 9.15 * sx, 0.93, Math.PI - 0.93); else g.arc(X(0), Z(-94), 9.15 * sx, Math.PI + 0.93, 2 * Math.PI - 0.93); g.stroke();
    g.fillStyle = 'rgba(245,245,238,.95)'; g.beginPath(); g.arc(X(0), Z(zz(11)), .14 * sx, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const pitch = new THREE.Mesh(new THREE.PlaneGeometry(68, 105), new THREE.MeshStandardMaterial({ map: pitchTex(), roughness: .95 }));
pitch.rotation.x = -Math.PI / 2; pitch.position.set(0, 0, -52.5); pitch.receiveShadow = true; scene.add(pitch);
// the surround: a darker ground, low boards, a stand and a tree line in the haze
const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#3f5b2e', roughness: 1 })); outer.rotation.x = -Math.PI / 2; outer.position.y = -.02; scene.add(outer);
const boardC = document.createElement('canvas'); boardC.width = 1024; boardC.height = 64; { const g = boardC.getContext('2d'); g.fillStyle = '#16130f'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#E8622C'; g.font = '800 34px Barlow, sans-serif'; for (let i = 0; i < 4; i++) g.fillText('MM STUDIOS', 30 + i * 256, 44); }
const bt = new THREE.CanvasTexture(boardC); bt.colorSpace = THREE.SRGBColorSpace; bt.wrapS = THREE.RepeatWrapping; bt.repeat.set(6, 1);
const boards = new THREE.Mesh(new THREE.BoxGeometry(80, .9, .2), new THREE.MeshStandardMaterial({ map: bt, roughness: .6 })); boards.position.set(0, .45, 5); scene.add(boards);
const stand = new THREE.Mesh(new THREE.BoxGeometry(110, 7, 10), new THREE.MeshStandardMaterial({ color: '#8a8378', roughness: .9 })); stand.position.set(0, 3.5, 14);  scene.add(stand);
const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(3.2, 13, 7), new THREE.MeshStandardMaterial({ color: '#2f4527', roughness: 1 }), 70);
{ const m = new THREE.Matrix4(); for (let i = 0; i < 70; i++) { const side = i % 2 ? 1 : -1, z = -125 + (i >> 1) * 4; m.makeScale(1, .8 + (i * 7 % 5) * .1, 1).setPosition(side * (52 + (i * 13 % 7)), 6, z); trees.setMatrixAt(i, m); } scene.add(trees); }
// ---- the goal: white posts and bar (12 cm), a net with depth ----
const GOAL = SIM.GOAL, postM = new THREE.MeshStandardMaterial({ color: '#f7f7f2', roughness: .35 }), goal = new THREE.Group();
const cyl = (len, x, y, z, rx, rz) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(GOAL.post, GOAL.post, len, 16), postM); m.position.set(x, y, z); m.rotation.set(rx || 0, 0, rz || 0); m.castShadow = true; goal.add(m); };
cyl(GOAL.h, -GOAL.w / 2, GOAL.h / 2, 0); cyl(GOAL.h, GOAL.w / 2, GOAL.h / 2, 0); cyl(GOAL.w + .12, 0, GOAL.h, 0, 0, Math.PI / 2);
const netC = document.createElement('canvas'); netC.width = netC.height = 64; { const g = netC.getContext('2d'); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62); }
const nt = new THREE.CanvasTexture(netC); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; const netM = (rx, ry) => { const t = nt.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .7 }); };
const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.w, GOAL.h), netM(60, 20)); back.position.set(0, GOAL.h / 2, 2); goal.add(back);
const roof = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.w, 2), netM(60, 16)); roof.rotation.x = Math.PI / 2; roof.position.set(0, GOAL.h, 1); goal.add(roof);
for (const s of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(2, GOAL.h), netM(16, 20)); side.rotation.y = Math.PI / 2; side.position.set(s * GOAL.w / 2, GOAL.h / 2, 1); goal.add(side); }
scene.add(goal); { const g2 = goal.clone(); g2.rotation.y = Math.PI; g2.position.z = -105; scene.add(g2); }
// ---- weather, after the 00GameDevs references (our own code): ground-hugging mist (the grass is the pitch surface only, no blades) ----
const WIND = { t: 0 };
const mistMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color('#e8ecee') }, uA: { value: .08 } },
  vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `uniform float uT; uniform vec3 uC; uniform float uA; varying vec2 vU; varying vec3 vP;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){ vec2 p = vP.xz*.06 + vec2(uT*.02, uT*.008); float f = n(p)*.55 + n(p*2.3 - uT*.03)*.3 + n(p*5.1)*.15;
      float edge = smoothstep(0.,.25,vU.x)*smoothstep(1.,.75,vU.x)*smoothstep(0.,.25,vU.y)*smoothstep(1.,.75,vU.y);
      gl_FragColor = vec4(uC, uA * smoothstep(.35,.8,f) * edge); }` });
for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(220, 160), mistMat); m.rotation.x = -Math.PI / 2; m.position.set(0, .25 + i * .35, -52); m.renderOrder = 2; scene.add(m); }
// ---- the ball: a size 5; its panels, spin, shadow and trail are drawn in gfx.js ----
const ball = new THREE.Mesh(new THREE.SphereGeometry(SIM.R, 32, 20), new THREE.MeshStandardMaterial({ roughness: .5 })); ball.castShadow = true; scene.add(ball);
const GFX = initGfx({ THREE, scene, cam, R3, ball, SIM, pitch, lite, st: () => ST, look: () => CAM.look, prev: () => prevG }); /* the look on top (gfx.js): ball, trail, target ring, kicker, grass detail */
// ---- Scout and the other players: the family model and clip bank. One load per player (no skeleton clone in the vendored three) ----
const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder); const BASE = '../golf/assets/scout/';
const clipsP = L.loadAsync(BASE + 'scout_clips.mo.glb').catch(() => L.loadAsync(BASE + 'scout_clips.glb'));
const bodyP = fetch(BASE + 'scout_lod1.glb').then(r => r.arrayBuffer());
function player(tint) { return Promise.all([bodyP.then(b => L.parseAsync(b.slice(0), BASE)), clipsP]).then(([m, c]) => { const sc = m.scene, B = {};
  sc.traverse(x => { if (x.name.startsWith('prop_')) x.visible = false; if (x.isBone) B[x.name] = x; if (x.isMesh) { x.castShadow = true; x.frustumCulled = false; if (tint && x.name === 'Scout_Body') { x.material = x.material.clone(); x.material.color.set(tint); /* away kit: tint the texture's brightness, not its warm hue, or slate over orange reads dark brown */
      x.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vec3(dot(diffuseColor.rgb / max(diffuse, vec3(.001)), vec3(.3, .59, .11))) * diffuse * 1.6;'); }; x.material.customProgramCacheKey = () => 'kit-luma'; } } });
  const root = new THREE.Group(); root.add(sc); sc.scale.setScalar(.94); /* Scout's bind pose is 1.63 m at scale 1, so .94 gives 1.8 m with the ears, against the real 105 x 68 m pitch */ scene.add(root); const mx = new THREE.AnimationMixer(sc), clips = {}; for (const a of c.animations) clips[a.name] = a;
  const P = { root, B, mx, clips, cur: null, bindX: Object.fromEntries(['thighL', 'thighR', 'shinL', 'shinR'].filter(n => B[n]).map(n => [n, B[n].rotation.x])), play(name, o = {}) { const cl = clips[name]; if (!cl) return; const a = mx.clipAction(cl); if (P.cur && P.cur !== a) P.cur.fadeOut(o.fade ?? .3); if (o.once || !a.isRunning()) a.reset(); else a.stopFading(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.timeScale = o.speed || 1; a.fadeIn(o.fade ?? .3).play(); P.cur = a; } };
  return P; }); }
const CAM = { look: new THREE.Vector3(0, 0, -30) };
function resize() { const w = innerWidth, h = innerHeight; R3.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 62 : 50; cam.updateProjectionMatrix(); if (ST.M) frameCam(true); } addEventListener('resize', resize);
// ---- state. The moment is live: the clock runs from the last touch, runs go and the defence shifts. Touch the ball to stop the world and draw ----
const ST = { M: null, mode: 'free', lines: [], res: null, phase: 'title', clock: 0, att: [], def: [], keeper: null, seed: 1, diff: .5 };
/* freeze to decide (the default): at every touch the clock stops until he commits a pass, a shot or a turn and run.
   The live layer (layers.js) is the hybrid clock: frozen while you pick a type and line up, 10% once the aim is held, full speed on release */
const LYR = window.KickLayers, FREEZE = () => !LYR.F.live && ST.mode !== 'big', LEAD = .3; /* he shapes up for LEAD s of live play between Go and the strike, so his mates read it from where they are */
const TEAM = { att: null, def: '#4a5866', keeper: '#3F8F4F' }; /* our side in Scout's own colours, theirs in slate, their keeper in green */
const disc = (col, r = .6) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .4, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .012; return m; };
const face = (p, x, z, tx, tz) => { p.root.position.set(x, 0, z); if (Math.hypot(tx - x, tz - z) > .05) p.root.rotation.y = Math.atan2(tx - x, tz - z); };
function move(p, x, z, tx, tz, dt, opts) { /* render follow: a critically damped spring (omega 14, about 0.15 s) on top of the model, so a change of velocity at a touch blends instead of kinking; a gap over 6 m is a new scene and cuts */
  /* render follow on the offset from the model (critically damped, omega 10; 16 with layer 'phys', where the sim itself is smooth, so the drawing trails it less): velocity stays continuous through a kink, so a run or dribble
     start blends over about 0.2 s and a receiver bleeds his arrival speed over about 0.4 s instead of freezing; no lag at steady pace */
  if (opts && opts.snap) { p.fp = [x, z]; p.gp = [x, z]; p.fv = [0, 0]; p.rp = [x, z]; } /* the clock stands: drawn exactly where the sim has him */
  else if (dt > 0 && dt < (LYR.F.follow ? .25 : .1) && p.fp && Math.hypot(x - p.fp[0], z - p.fp[1]) < 6) { const dtc = dt > .1 ? .1 : dt, w = LYR.F.phys ? 16 : 10, e = Math.exp(-w * dtc); for (let k = 0; k < 2; k++) { const g = k ? z : x, mv = (g - p.gp[k]) / dtc, o = p.fp[k] - p.gp[k], ov = p.fv[k] - mv, t = (ov + w * o) * dtc, no = (o + t) * e, nv = (ov - w * t) * e; p.gp[k] = g; p.fp[k] = g + no; p.fv[k] = mv + nv; } x = p.fp[0]; z = p.fp[1]; } else { p.fp = [x, z]; p.gp = [x, z]; p.fv = [0, 0]; }
  /* never faster than a body: if the model jumps (a re-read aim moves a run), the drawn man closes the gap at up to 11 m/s instead of warping; layer 'follow' allows 16 on a slow frame so he keeps up with several ticks of real movement */
  if (dt > 0 && p.rp && Math.hypot(x - p.rp[0], z - p.rp[1]) < 6) { const ex = x - p.rp[0], ez = z - p.rp[1], d = Math.hypot(ex, ez), mx = (LYR.F.follow ? 16 : 11) * dt; if (d > mx) { x = p.rp[0] + ex * mx / d; z = p.rp[1] + ez * mx / d; } } p.rp = [x, z];
  const o = p.root.position, dx = x - o.x, dz = z - o.z, raw = dt > 0 ? Math.hypot(dx, dz) / dt : 0; p.sp = p.sp == null ? raw : p.sp + (raw - p.sp) * Math.min(1, dt * 6); const sp = (opts && opts.sp != null) ? (p.msp = (p.msp == null ? opts.sp : p.msp + (opts.sp - p.msp) * Math.min(1, Math.max(dt, 0) * 8)), (dt > 0 ? p.sp : p.msp)) : p.sp;
  /* lean from the body's acceleration (KickPhys.lean's rule on the rendered motion): forward into a start, back into a stop, inward in a turn */
  if (dt > 0) { const vx = dx / dt, vz = dz / dt; if (p.pv && raw < 15) { const ax = (vx - p.pv[0]) / dt, az = (vz - p.pv[1]) / dt; p.ac = p.ac || [0, 0]; p.ac[0] += (ax - p.ac[0]) * Math.min(1, dt * 5); p.ac[1] += (az - p.ac[1]) * Math.min(1, dt * 5); } p.pv = [vx, vz];
    if (p.ac) { const ry = p.root.rotation.y, fx = Math.sin(ry), fz = Math.cos(ry), al = p.ac[0] * fx + p.ac[1] * fz, ap = p.ac[0] * fz - p.ac[1] * fx, lf = Math.max(-.3, Math.min(.4, al / 9.81)) * .6, ls = Math.max(-.45, Math.min(.45, ap / 9.81)) * .7, body = p.full ? p.full.root : p.px;
      if (body) { body.rotation.x = lf; body.rotation.z = ls; } } }
  /* a player running faces where he runs (blended toward the ball as he slows), so nobody slides sideways at speed */
  if (opts && opts.h) { p.root.position.set(x, 0, z); const ry = Math.atan2(opts.h[0], opts.h[1]), cur = p.root.rotation.y; let dd = ry - cur; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); p.root.rotation.y = cur + dd * (dt > 0 ? Math.min(1, dt * 8) : .25); }
  else if (sp > 2.2 && dt > 0) { p.root.position.set(x, 0, z); const ry = Math.atan2(dx, dz), cur = p.root.rotation.y; let dd = ry - cur; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); p.root.rotation.y = cur + dd * Math.min(1, dt * 8); } else face(p, x, z, tx, tz);
  const gait = (opts && opts.sp != null) ? (p.msp != null ? p.msp : opts.sp) : sp;
  const want = (p.want === 'stride' ? gait > .35 : gait > 1.05) ? 'stride' : p.rest; /* wider hysteresis, less clip flicker */ if (p.want !== want) { p.want = want; p.play(want, { speed: want === 'stride' ? cad(gait) : 1, fade: .45 }); } else if (want === 'stride' && p.full && p.full.cur) p.full.cur.timeScale = cad(gait); }
/* stride rate from speed (KickPhys.gait: 1.4 strides a second jogging up to 2.4 sprinting, the rest of the speed is stride length), against the clip's own rate */
/* foot sliding: tools/foot-slide.mjs samples the stride clip with the body held still; the planted foot sweeps back at 1.28 m/s at
   timeScale 1 (Scout's legs are short, a 0.26 m sweep). The slide on the ground is |v - timeScale x 1.28|, so the clip plays at
   v / 1.28 up to 3x (no slide to 3.8 m/s), and above that the stride rate tops out and the rest shows as a long floaty stride */
const VCLIP = 1.28, cad = sp => Math.min(3, Math.max(.5, sp / VCLIP));
// ---- LOD: every player starts as a light stand in (capsule and head, shared geometry) so the pitch is up at once.
// Only a small pool of full Scout models is parsed (9 instead of 22) and handed to the players nearest the ball ----
const PX = { body: new THREE.CapsuleGeometry(.26, .9, 3, 8), head: new THREE.SphereGeometry(.17, 10, 8) }, skin = new THREE.MeshLambertMaterial({ color: '#c9a27e' });
function slot(tint, ring, rest) { const root = new THREE.Group(), px = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: tint || '#E8622C' });
  const b = new THREE.Mesh(PX.body, m); b.position.y = .73; b.castShadow = true; const h = new THREE.Mesh(PX.head, skin); h.position.y = 1.36; h.castShadow = true; px.add(b, h); px.scale.setScalar(1.18); root.add(px, disc(ring)); scene.add(root);
  const P = { root, px, full: null, rest, want: null, play(n, o) { if (P.full) P.full.play(n, o); }, mx: { update(dt) { if (P.full) { P.full.mx.update(dt); stretch(P.full, P.want === 'stride' ? P.sp || 0 : 0); plantRoot(P); } } } }; return P; }
/* sprint stride: the clip's steps top out at 3x (3.8 m/s), so above that the thighs and shins swing wider, up to 1.75x, and the stride lengthens
   to match the ground speed; the planted foot then stays planted instead of sliding (tools/foot-slide.mjs: 52 percent slide at 8 m/s before) */
const _e = new THREE.Euler();
function stretch(F, sp) { const k = Math.min(1.75, Math.max(1, sp / (3 * VCLIP))); if (k <= 1.001) return; const B = F.B; if (!F.bind) { F.bind = {}; }
  for (const n of ['thighL', 'thighR', 'shinL', 'shinR']) { const b = B[n]; if (!b) continue; if (F.bind[n] == null) F.bind[n] = F.bindX && F.bindX[n] != null ? F.bindX[n] : 0; _e.setFromQuaternion(b.quaternion); _e.x = F.bind[n] + (_e.x - F.bind[n]) * k; b.quaternion.setFromEuler(_e); } }
/* keep every drawn body on the grass: after a stride stretch, a slide lean or a dive clip, lift the model so the lowest foot or mesh is at y 0, never below */
const _py = new THREE.Vector3();
function plantRoot(p) { if (!p || !p.root) return; p.root.position.y = Math.max(0, p.root.position.y); const F = p.full; if (!F || !F.root) return;
  F.root.updateMatrixWorld(true); let minY = Infinity; const B = F.B || {};
  for (const n of ['footL', 'footR', 'toeL', 'toeR', 'ankleL', 'ankleR', 'Foot_L', 'Foot_R', 'mixamorigLeftFoot', 'mixamorigRightFoot']) { const b = B[n]; if (!b) continue; b.getWorldPosition(_py); if (_py.y < minY) minY = _py.y; }
  if (minY === Infinity) F.root.traverse(o => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (box.min.y < minY) minY = box.min.y; });
  if (minY < 0 && minY !== Infinity) F.root.position.y += -minY; }
function plantAll() { if (!loaded) return; for (const p of [ST.keeper, ...ST.att, ...ST.def]) if (p && p.root && p.root.visible !== false) plantRoot(p); }
function give(P, F) { if (P.full === F) return; if (F.owner) { F.owner.full = null; F.owner.px.visible = true; F.owner.want = null; } F.owner = P; P.full = F; P.px.visible = false; P.root.add(F.root); F.root.position.set(0, 0, 0); F.root.rotation.set(0, 0, 0); P.want = null; }
const POOL = { att: [], def: [] }; let loaded = false;
ST.att = [...Array(11)].map(() => slot(TEAM.att, '#E8622C', 'ready')); ST.def = [...Array(10)].map(() => slot(TEAM.def, '#26303a', 'field_ready')); ST.keeper = slot(TEAM.keeper, '#26303a', 'keeper_crouch'); loaded = true;
const full = tint => player(tint).then(F => (scene.remove(F.root), F));
/* every player is a full Scout: the nearest few load first so the play is readable at once, then the rest fill in batches (the stand ins only show while loading) */
const fill = (k, tint, n) => Promise.all([...Array(n)].map(() => full(tint).then(F => { POOL[k].push(F); if (ST.M) lod(); })));
const ready = full(TEAM.keeper).then(F => give(ST.keeper, F)).then(() => Promise.all([fill('att', TEAM.att, 5), fill('def', TEAM.def, 3)])).then(() => { POOL.ok = true; if (ST.M) { lod(); pose(ST.T0 + ST.clock, 0); } });
ready.then(() => fill('att', TEAM.att, 6)).then(() => fill('def', TEAM.def, 7)).then(() => { POOL.all = true; if (ST.M) { lod(); pose(ST.T0 + ST.clock, 0); } });
function lod() { if (!ST.S) return; const b = ST.S.ball; for (const [k, arr, pts] of [['att', ST.att, ST.S.A], ['def', ST.def, ST.S.D]]) { const pool = POOL[k]; if (!pool.length) continue;
  const order = pts.map((p, i) => [p ? Math.hypot(p[0] - b[0], p[1] - b[1]) : 1e9, i]).sort((a, c) => a[0] - c[0]).slice(0, pool.length).map(x => x[1]);
  const keep = new Set(order), free = pool.filter(F => !F.owner || !keep.has(arr.indexOf(F.owner))); for (const i of order) if (!arr[i].full) give(arr[i], free.shift()); } }
// ---- where everyone is at moment time T (the moment's own model, the same one the rules and the evaluator read) ----
const v2on = () => !!(ST.W && window.KickMove && window.KickMove.on());
function pose(T, dt, ballOver) { if (v2on()) return poseV2(dt, ballOver);
  const M = ST.M, ev = ((D.on || ST.plan) && ST.evP) || ST.ev, S = G.stateAt(M, T, ev); ST.S = S; const b = ballOver || [S.ball[0], .11, S.ball[1]];
  if (loaded) { ST.att.forEach((P, i) => { if (i >= S.A.length) P.root.visible = false; }); S.A.forEach((p, i) => { let x = p[0], z = p[1]; /* soft visual separation if two mates stack (model overlap), without changing the sim */
    for (let j = 0; j < i; j++) { const q = S.A[j]; if (!q) continue; const dx = x - q[0], dz = z - q[1], d = Math.hypot(dx, dz); if (d < .85 && d > 1e-3) { const k = (.85 - d) * .45; x += dx / d * k; z += dz / d * k; } }
    const P = ST.att[i]; P.root.visible = true; const tx = i === S.h ? x : b[0], tz = i === S.h ? 0 : b[2]; move(P, x, z, i === S.h && !ballOver ? x : tx, i === S.h && !ballOver ? z + 5 : tz, dt); });
    ST.def.forEach((P, i) => { const p = S.D[i], hd = S.Dh && S.Dh[i]; P.root.visible = !!p; if (p) move(P, p[0], p[1], hd ? p[0] + hd[0] * 5 : b[0], hd ? p[1] + hd[1] * 5 : b[2], dt); });
    ST.keeper.root.visible = true; if (!ST.keeper.diving) move(ST.keeper, S.K[0], S.K[1] - .3, b[0], b[2], dt); }
  ball.position.set(b[0], Math.max(SIM.R, b[1]), b[2]); return S; }
// ---- camera: high behind the ball, looking up the pitch at the players who matter for this touch ----
function frameCam(snap, ex, eo = {}) { const S = ST.S, b = S.ball, tall = innerHeight > innerWidth, CT = window.__camT || {}, el = ST.M && ST.M.eleven;
  /* Free eleven: frame the unit, not only the two nearest mates, so width and the far side stay on screen instead of looking like a crowd around the ball */
  const behind = el ? 24 : 6, far = CT.far || (el ? (tall ? 48 : 52) : 30), nearR = CT.near || (el ? (tall ? 22 : 26) : (tall ? 10 : 12));
  const near = p => Math.hypot(p[0] - b[0], p[1] - b[1]) < nearR && p[1] > b[1] - behind;
  const dd = p => Math.hypot(p[0] - b[0], p[1] - b[1]), kn = (arr, k) => arr.filter(p => p && dd(p) > .5 && dd(p) < far && p[1] > b[1] - behind).sort((p, q) => dd(p) - dd(q)).slice(0, k);
  /* frame the ball, its nearest options and markers, and any run within the near radius; pull back only when those demand it (a long switch) */
  if (eo.over) return overCam(snap);
  const aw = eo.wide ? [...kn(S.A, tall ? 6 : 9).filter(p => dd(p) < (tall ? 26 : 34)), ...kn(S.D, tall ? 3 : 4).filter(p => dd(p) < 16)] : null;
  const pts = aw ? [b, ...aw] : ex ? [b, ...ex] : [b, ...kn(S.A, CT.ka || (el ? (tall ? 7 : 9) : (tall ? 2 : 3))), ...kn(S.D, CT.kd || (el ? 2 : 1)), ...S.A.filter(p => near(p) && p[1] > b[1] + 4)]; if (!ex && b[1] > (tall ? -28 : -40)) pts.push([-3.66, 0], [3.66, 0]); const V = pts.map(p => new THREE.Vector3(p[0], 0, p[1]));
  const c = new THREE.Vector3(); V.forEach(p => c.add(p)); c.multiplyScalar(1 / V.length); c.lerp(new THREE.Vector3(b[0], 0, b[1]), aw ? .2 : ex ? .35 : CT.lb || (el ? (tall ? .4 : .25) : (tall ? .6 : .3)));
  const span = ex ? Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0])) : 0, ang = eo.ang && tall ? eo.ang : ex && tall && span > 30 ? .95 : CT.ang || (el ? (tall ? .58 : .62) : (tall ? .5 : .58));
  /* on the wing, yaw the camera inward so the box, the cutback and a cross stay in view, not a look down the touchline; the spring keeps it from snapping */
  const wing = Math.max(0, (Math.abs(b[0]) - 16) / 14), yaw = wing * .38 * Math.sign(b[0] || 1);
  if (wing > 0) { const box = new THREE.Vector3(Math.max(-16, Math.min(16, b[0] * (1 - .55 * wing))), 0, Math.min(-2, b[1] + 8 + 10 * wing)); c.lerp(box, .35 + .35 * wing); }
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(ang), Math.sin(ang), -Math.cos(yaw) * Math.cos(ang)), probe = cam.clone(); let d = CT.d0 || (el ? (tall ? 20 : 16) : (tall ? 13 : 9)), pos = new THREE.Vector3();
  const put = () => { pos.copy(c).addScaledVector(dir, d); probe.position.copy(pos); probe.lookAt(c); probe.updateMatrixWorld(); };
  for (; d < (aw ? (tall ? 34 : 60) : ex ? 95 : CT.dmax || (el ? (tall ? 46 : 70) : (tall ? 26 : 95))); d += 1) { put(); if (V.every(p => { const v = p.clone().project(probe); return (aw ? Math.abs(v.x) < .86 && v.y > -.55 && v.y < .78 : ex ? Math.abs(v.x) < (LYR.F.follow ? .84 : .72) && v.y > (LYR.F.follow ? -.5 : -.35) && v.y < (LYR.F.follow ? .8 : .7) : Math.abs(v.x) < (CT.xb || (tall ? 1.4 : .9)) && v.y > -.8 && v.y < .82); })) break; }
  if (!aw && !ex && (ST.pull || 1) > 1) { d *= ST.pull; put(); } /* later touches sit a little wider */
  if (pos.y < 4) pos.y = 4; /* never inside the players */
  if (!snap && CAM.to && pos.distanceTo(CAM.to.pos) < .4 && c.distanceTo(CAM.to.tgt) < .4) { lod(); return; } /* hysteresis: no jitter from tiny reframes */
  CAM.to = { pos, tgt: c }; if (snap) { cam.position.copy(pos); CAM.look.copy(c); cam.lookAt(c); }
  lod(); sun.position.set(c.x - 30, 45, c.z - 20); sun.target.position.copy(c); }
/* the tactical view at Play on: high and nearly overhead, framing both teams' whole shape, so he reads positions before the action view */
function overCam(snap) { const S = ST.S, bl = S.ball, rad = ST.M && ST.M.eleven ? 62 : 32, P = [...S.A, ...S.D].filter(p => p && (!bl || Math.hypot(p[0] - bl[0], p[1] - bl[1]) < rad)).concat(bl ? [bl] : []), V = P.map(p => new THREE.Vector3(p[0], 0, p[1])), c = new THREE.Vector3(); V.forEach(p => c.add(p)); c.multiplyScalar(1 / V.length);
  const tall = innerHeight > innerWidth, ang = tall ? 1.08 : 1.0 /* a raised tactical angle, 57 to 62 degrees, not straight down */;
  const wing = bl ? Math.max(0, (Math.abs(bl[0]) - 16) / 14) : 0, yaw = wing * .22 * Math.sign((bl && bl[0]) || 1); if (wing > 0) c.x *= (1 - .25 * wing);
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(ang), Math.sin(ang), -Math.cos(yaw) * Math.cos(ang)), probe = cam.clone(), pos = new THREE.Vector3(); let d = 20;
  for (; d < 160; d += 2) { pos.copy(c).addScaledVector(dir, d); probe.position.copy(pos); probe.lookAt(c); probe.updateMatrixWorld(); if (V.every(p => { const v = p.clone().project(probe); return Math.abs(v.x) < .9 && Math.abs(v.y) < .85; })) break; }
  CAM.to = { pos, tgt: c }; if (snap) { cam.position.copy(pos); CAM.look.copy(c); cam.lookAt(c); } lod(); }

function poseV2(dt, ballOver) {
  /* layer 'space': the sim keeps bodies apart, so the drawing shows the sim as it is (no drawn push), and while the clock stands
     (the decide frame, between touches) every man is drawn exactly where the sim has him, the carrier on the ball. Off: the old drawn push */
  const MV = window.KickMove, SP = !!LYR.F.space, still = SP && ST.rate === 0 && ST.phase !== 'anim', u = still ? 1 : MV.DT ? Math.max(0, Math.min(1, (ST.acc || 0) / MV.DT)) : 1, V = MV.view(ST.W, u);
  const S = { T: V.T, A: V.A.map(p => [p.x, p.z]), D: V.D.map(p => [p.x, p.z]), Av: V.A.map(p => [p.vx, p.vz]), Dv: V.D.map(p => [p.vx, p.vz]), Dh: V.D.map(p => [p.hx, p.hz]), K: [V.K.x, V.K.z], ball: [V.ball.x, V.ball.z], h: V.held ? V.h : -1 };
  ST.S = S; const b = ballOver || [V.ball.x, Math.max(SIM.R, V.ball.y), V.ball.z];
  if (loaded) { ST.att.forEach((P, i) => { if (i >= V.A.length) P.root.visible = false; });
    /* drawn bodies never stand inside each other (either team): a soft, continuous push apart, the man on the ball held still; the sim is untouched */
    const BX = [...V.A.map((p, i) => ({ x: p.x, z: p.z, w: i === S.h ? 0 : 1 })), ...V.D.map(p => ({ x: p.x, z: p.z, w: 1 })), { x: V.K.x, z: V.K.z - .3, w: ST.keeper && ST.keeper.diving ? 0 : 1 }], MIN = .8;
    if (!SP) for (let it = 0; it < 2; it++) for (let i = 0; i < BX.length; i++) for (let j = i + 1; j < BX.length; j++) { const a = BX[i], c = BX[j], dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz);
      if (d >= MIN || d < 1e-4 || a.w + c.w === 0) continue; const k = (MIN - d) / (a.w + c.w); a.x -= dx / d * k * a.w; a.z -= dz / d * k * a.w; c.x += dx / d * k * c.w; c.z += dz / d * k * c.w; }
    V.A.forEach((p, i) => { const x = BX[i].x, z = BX[i].z;
      const P = ST.att[i]; P.root.visible = true; const tx = i === S.h ? x : b[0], tz = i === S.h ? z + 5 : b[2];
      move(P, x, z, tx, tz, dt, { sp: Math.hypot(p.vx, p.vz), h: [p.hx, p.hz], follow: true, snap: still }); });
    ST.def.forEach((P, i) => { const p = V.D[i]; P.root.visible = !!p; if (p) { const q = BX[V.A.length + i]; move(P, q.x, q.z, q.x + p.hx * 5, q.z + p.hz * 5, dt, { sp: Math.hypot(p.vx, p.vz), h: [p.hx, p.hz], follow: true, snap: still }); } });
    ST.keeper.root.visible = true; const kq = BX[BX.length - 1]; if (!ST.keeper.diving) move(ST.keeper, kq.x, kq.z, b[0], b[2], dt, { sp: Math.hypot(V.K.vx, V.K.vz), h: [V.K.hx, V.K.hz], follow: true, snap: still }); }
  ball.position.set(b[0], Math.max(SIM.R, b[1]), b[2]); return S; }
const decCapOf = M => M.daily ? RU.DAILY_DEC : M.eleven ? RU.ELEVEN_DEC : RU.MAXDEC;
function v2Settle(W) {
  const mid = ST.mid, same = () => ST.mid === mid && ST.W === W, over = !!(W.end && W.end !== 'open');
  ST.T0 = W.t; ST.clock = 0; ST.phase = over ? 'over' : 'settle'; ST.v2go = false; ST.anim = null; ST.acc = 0;
  ST.frozen = !over && FREEZE(); ST.freezeAt = null; ST.waitTo = null; ST.plan = null; planUI(); clearDraw();
  ST.res = { ev: W.log || [], T: W.t, h: W.h, end: W.end || 'open', dec: W.dec || [] };
  ST.d = (W.dec && W.dec[W.dec.length - 1]) || { out: (W.event && W.event.kind) || 'open', from: ST.S && ST.S.ball };
  ST.closeAt = null; /* the press bar is a v1 forecast; under v2 the press is on the grass */
  if (over) {
    if (ST.mode === 'tut') { endMark(ST.d); setTimeout(() => { if (same()) tutAfter(); }, 420); return; }
    if (ST.mode === 'eleven') { endMark(ST.d); setTimeout(() => { if (same()) elevenEnd(); }, 500); return; }
    review(); return;
  }
  endMark(ST.d); setTimeout(() => { if (!same() || ST.phase !== 'settle') return; clearLanes(); nextTouch(); }, 380);
}
/* a pull in progress is dropped whenever the move moves on without him */
function clearDraw() { if (!D.on) return; D.on = false; $('knob').classList.remove('on'); for (const m of prevG.children) if (m !== prevDot) m.geometry.dispose(); prevG.clear(); carryMarks(null); }
/* he can only aim when the ball is at his feet and the move is still on */
const canAim = () => !v2on() || !!(ST.W && ST.W.held && ST.W.h >= 0 && !ST.W.end && !ST.v2go && ST.phase !== 'settle' && ST.phase !== 'over');
/* the sim clock runs on real elapsed time (up to a quarter second a frame), so a slow device plays at full speed in fewer frames;
   only the drawing is smoothed on the short dt. MV.settled ends any touch
   after FLIGHT (or CARRY) seconds of game time, the same rule the record uses, so a flight can never wait on a frame that never comes */
const SIMCAP = 15;
function liveV2(dt, raw) {
  const MV = window.KickMove, W = ST.W, aiming = ST.phase === 'draw' && D.on, g = raw == null ? dt : raw;
  if (ST.phase === 'settle' || ST.phase === 'over' || ST.phase === 'ready') { ST.rate = 0; poseV2(dt); plantAll(); return; } /* the clock stands between touches and after the end */
  if (ST.phase === 'anim' || ST.v2go) {
    ST.rate = 1; ST.acc = (ST.acc || 0) + g;
    let nTicks = 0; if (ST.acc > SIMCAP * MV.DT) ST.acc = SIMCAP * MV.DT; /* a stalled tab catches up a little, never a burst */
    while (ST.acc >= MV.DT) { MV.tick(W, ST.M); ST.acc -= MV.DT; ST.clock = W.t - (ST.T0 || 0); nTicks++;
      if (MV.settled(W)) { MV.finish(W, ST.M); if (!W.end && W.dec.length >= decCapOf(ST.M)) W.end = 'time'; /* the record stops at the same touch count */ ST.acc = 0; poseV2(dt, null, 0); plantAll(); v2Settle(W); return; } }
    poseV2(dt, null, 0); plantAll(); camFlight(dt); return;
  }
  if (document.querySelector('.card.on')) return;
  if (ST.frozen && ST.waitTo == null) { ST.rate = 0; poseV2(dt); plantAll(); if (aiming) { preview.n = (preview.n || 0) + 1; if (preview.n % 3 === 0) preview(); } return; }
  const rate = liveRate(aiming); if (rate <= 0) { ST.rate = 0; poseV2(dt); plantAll(); return; }
  ST.rate = rate; ST.acc = (ST.acc || 0) + g * rate;
  let nTicks = 0; if (ST.acc > SIMCAP * MV.DT) ST.acc = SIMCAP * MV.DT;
  while (ST.acc >= MV.DT) { MV.tick(W, ST.M); ST.acc -= MV.DT; nTicks++; if (W.end) break; }
  ST.clock = W.t - (ST.T0 || 0);
  if (W.end || W.t > (ST.M.limit || 80)) { MV.before(W, ST.M, ST.T0); poseV2(dt, null, 0); v2Settle(W); return; }
  poseV2(dt, null, 0); plantAll(); camLive(dt);
}
/* in flight the view keeps the ball and where it is going on screen, reframed a few times a second on the spring */
function camFlight(dt) { const W = ST.W, B = ST.S && ST.S.ball; if (!W || !B) return;
  const fol = !!(LYR.F && LYR.F.follow); followT -= dt;
  let edge = false; if (fol) { const v = new THREE.Vector3(B[0], 0.2, B[1]).project(cam); edge = Math.abs(v.x) > 0.82 || Math.abs(v.y) > 0.82; }
  if (followT > 0 && !edge) return; followT = fol ? .08 : .25;
  const ex = [B.slice()]; if (fol && W.ball && !W.held) { const vx = W.ball.v[0], vz = W.ball.v[2], sp = Math.hypot(vx, vz); if (sp > 2) ex.push([B[0] + vx * 0.45, B[1] + vz * 0.45]); }
  if (W._land && !W.held) ex.push(W._land.slice()); else if (W.carry) ex.push(W.carry.slice()); frameCam(false, ex); }
function submitV2(line, lead = 0) {
  const MV = window.KickMove, W = ST.W; if (!canAim()) { ST.plan = null; planUI(); return; }
  ST.plan = null; ST.frozen = false; ST.waitTo = null; ST.rate = 1; $('plan').classList.remove('on'); tip('');
  const t0 = ST.T0 != null ? ST.T0 : W.t; ST.lines = [...ST.lines, line];
  if (lead > 0) MV.advance(W, ST.M, lead);
  if (MV.before(W, ST.M, t0)) { v2Settle(W); return; } /* closed down in the lead in, or out of time */
  MV.begin(W, ST.M, line, t0); /* the same touch the record replays: options at the strike, the strike, then finish() when it settles */
  ST.v2go = true; ST.phase = 'anim'; ST.acc = 0; ST.spin = 0; ST.anim = null; followT = 0; camFlight(1);
}
// ---- a moment ----
const $h = (id, t) => ($(id).textContent = t), cards = () => document.querySelectorAll('.card'), hideCards = () => { for (const c of cards()) c.classList.remove('on'); };
function startMoment(M) { ST.mid = (ST.mid || 0) + 1; clearDraw(); ST.M = M; ST.lines = []; ST.W = (window.KickMove && window.KickMove.on()) ? window.KickMove.start(M) : null; ST.acc = 0; ST.v2go = false; ST.res = ST.W ? { ev: ST.W.log, T: 0, h: ST.W.h, end: 'open', dec: [] } : RU.play(M, []); ST.ev = ST.res.ev; ST.T0 = 0; ST.clock = 0; ST.phase = 'ready'; ST.closeAt = ST.W ? null : RU.closedAt(M, ST.ev, ST.res.h, 0, 8); ST.freeze = 0; ST.scan = SCAN; $('goPlay').classList.add('on'); /* the tactical long shot holds, no clock, until he presses Play on */
  clearInk(); clearLanes(); hideCards(); pose(0, 0); frameCam(!CAM.to, null, { over: true }); /* eases in from the last view; cuts only at boot */
  $h('lvName', ST.mode === 'daily' ? `Daily No. ${ST.day.no}` : ST.mode === 'eleven' ? 'Free eleven' : `Free play, moment ${ST.played + 1}`); $h('touch', M.name); $h('state', (ST.mode === 'eleven' ? elevenTally() + '. ' : '') + `${M.stateTxt}. ${M.attF} against ${M.defF}`);
  const w = M.wind; $('wind').style.display = w && (w[0] || w[1]) ? '' : 'none'; if (w) { $('wTxt').textContent = M.mph; $('wind').querySelector('svg').style.transform = `rotate(${Math.atan2(w[0], w[1]) * 180 / Math.PI}deg)`; } WIND.vec = w || [0, 0];
  $('pressW').style.display = proOn() ? 'none' : ''; tip(''); }
/* Play on: the camera eases from the long shot into the action view and play flows */
function playOn() { if (ST.phase !== 'ready') return; $('goPlay').classList.remove('on'); ST.phase = 'live'; ST.frozen = FREEZE(); ST.typeLock = false; ST.waitTo = null; planUI(); ST.pull = 1; followT = 0; frameCam(false); tip(ST.frozen ? 'Time stops while you choose. Pull back to aim' : 'Time stops while you choose. Once you hold the aim, it runs at a tenth'); setTimeout(() => { if (ST.phase === 'live') tip(''); }, 2200); }
function arrivalWait(M, ev, h, T0, max) { max = max == null ? (M.eleven ? 1.4 : 1.1) : max; for (let k = 0; k <= max * 10; k++) { const T = T0 + k / 10; let busy = false;
    M.A.forEach((a, i) => { if (busy || i === h || a.role === 'GK') return; if (G.chasing(M, ev, i, T)) { busy = true; return; }
      const c = G.callAt(ev, i, T), r = a.run, v = G.velAt(M, ev, i, T), moving = Math.hypot(v[0], v[1]) > 1.5;
      if (c && T <= (c.tr || c.t) + 2 && moving) { busy = true; return; }
      if (r && r.type !== 'hold' && T <= r.d0 + r.dur + .35 && moving) busy = true; });
    if (!busy && k >= 1) return +(T0 + k / 10).toFixed(3); } return +(T0 + max).toFixed(3); }
/* Free eleven: the title follows the play, by how far the ball is from their goal (goal line z = 0) */
function phaseName(W) { const b = W && W.ball && W.ball.p; if (!b) return null; const d = -b[2], x = Math.abs(b[0]); return d < 16.5 && x < 20.2 ? 'In the box' : d < 35 ? 'Final third' : d < 70 ? 'Midfield' : 'Build up'; }
function nextTouch() { if (v2on()) { const W = ST.W; if (ST.mode === 'eleven') { const n = phaseName(W); if (n) $h('touch', n); } ST.T0 = W.t; ST.clock = 0; ST.phase = 'live'; ST.frozen = FREEZE(); ST.freezeAt = null; ST.waitTo = null; ST.plan = null; planUI(); ST.freeze = 0; ST.scan = SCAN; clearInk(); clearLanes(); hideCards(); poseV2(1 / 60); followT = 0; ST.pull = 1.12; frameCam(false); tip('Pull to play on'); setTimeout(() => { if (ST.phase === 'live') tip(''); }, 1600); return; }
  const r = ST.res; ST.T0 = r.T; ST.clock = 0; ST.phase = 'live'; const hold = FREEZE() ? arrivalWait(ST.M, ST.ev, r.h, r.T) : r.T; ST.frozen = FREEZE() && hold <= r.T + 1e-9; ST.freezeAt = FREEZE() && !ST.frozen ? hold : null; ST.waitTo = null; ST.plan = null; planUI(); ST.closeAt = RU.closedAt(ST.M, ST.ev, r.h, r.T, r.T + 8); ST.freeze = 0; ST.scan = SCAN; clearInk(); clearLanes(); hideCards(); pose(r.T, 0); followT = 0; ST.pull = 1.12; frameCam(false); tip('Pull to play on'); setTimeout(() => { if (ST.phase === 'live') tip(''); }, 1600); } /* later touches stay on the action view, a little wider, with no scan hold */
const tip = t => { if (t && $('plan').classList.contains('on') && $('planTxt').textContent) t = ''; /* one line at a time: the plan bar speaks while time is stopped */ $('tip').textContent = t; $('tip').style.opacity = t ? 1 : 0; };
// ---- drawing ----
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v2 = new THREE.Vector2(), hit = new THREE.Vector3();
const onPitch = e => { v2.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1); ray.setFromCamera(v2, cam); return ray.ray.intersectPlane(ground, hit) ? [hit.x, hit.z] : null; };
const ribbon = (pts, w, y = .02) => { const pos = [], idx = []; for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1, nx = -dz / d * w, nz = dx / d * w; pos.push(pts[i][0] + nx, y, pts[i][1] + nz, pts[i][0] - nx, y, pts[i][1] - nz); }
  for (let i = 0; i < pts.length - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
const flat = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
const inkM = flat('#f4eee6', .9), tooFar = flat('#E8622C', .9), ink = new THREE.Mesh(new THREE.BufferGeometry(), inkM); ink.renderOrder = 5; ink.frustumCulled = false; scene.add(ink);
function drawInk(pts) { if (pts.length < 2) { ink.visible = false; return; } let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); ink.geometry.dispose(); ink.geometry = ribbon(pts, .14); ink.visible = true; ink.material = len > SIM.MAXLEN ? tooFar : inkM; }
const trailM = new THREE.LineBasicMaterial({ color: '#E8622C', transparent: true, opacity: .9, depthWrite: false }), trail = new THREE.Line(new THREE.BufferGeometry(), trailM); trail.renderOrder = 4; trail.frustumCulled = false; scene.add(trail);
function setTrail(path, n) { if (!path || n < 1) { trail.visible = false; return; } const a = new Float32Array((n + 1) * 3); for (let i = 0; i <= n; i++) { a[i * 3] = path[i][0]; a[i * 3 + 1] = Math.max(.03, path[i][1]); a[i * 3 + 2] = path[i][2]; }
  trail.geometry.dispose(); trail.geometry = new THREE.BufferGeometry(); trail.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); trail.visible = true; }
const clearInk = () => { ink.visible = false; trail.visible = false; };
const ring = new THREE.Mesh(new THREE.RingGeometry(.7, .8, 48), new THREE.MeshBasicMaterial({ color: '#f4eee6', transparent: true, opacity: .55, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .015; scene.add(ring);
const D = { on: false, pts: [] }, el = R3.domElement;
const peek = on => { if (ST.peek === on) return; ST.peek = on; followT = 0; $('peek').classList.toggle('on', on); };
addEventListener('keydown', e => { if (e.code === 'Space' && ST.phase === 'live') { peek(true); e.preventDefault(); } }); addEventListener('keyup', e => { if (e.code === 'Space') peek(false); });
$('peek').addEventListener('pointerdown', e => { e.stopPropagation(); if (ST.phase === 'live') peek(true); }); for (const t of ['pointerup', 'pointerleave', 'pointercancel']) $('peek').addEventListener(t, () => peek(false));
/* the aim: pull back from anywhere (like a golf swing), release to strike. The pull sets the direction (the ball goes the other way) and the power
   (how far, from the length on screen); bend the pull and the ball curls that way round; the type is the chip row, Auto picks it from the distance */
/* each kind of ball has its own colour on the preview and the trail */
const TCOL = { carry: '#FFD27A', pass: '#F4EEE6', ground: '#F4EEE6', through: '#7FD39A', shot: '#E8622C', driven: '#E8622C', instep: '#F2C14E', outside: '#F2C14E', lofted: '#7FB8E8', chip: '#C9A0E8' };
const AIMT = { type: 'auto' }, near = 6.5;
/* the pull is read as if it began on the ball, wherever the finger went down, so the same pull always means the same ball */
const onScr = (x, y) => onPitch({ clientX: x, clientY: y }), pullPts = () => { const b = ST.S.ball; pv.set(b[0], 0, b[1]).project(cam); const bx = (pv.x * .5 + .5) * innerWidth, by = (-pv.y * .5 + .5) * innerHeight, s0 = D.sx[0];
  const o = []; for (const q of D.sx) { const p = onScr(bx + q[0] - s0[0], by + q[1] - s0[1]); if (p) o.push(p); } return o; };
const aimNow = () => { const P = pullPts(); if (P.length < 2) return null; const a = P[0], c = P[P.length - 1], wx = a[0] - c[0], wz = a[1] - c[1], wl = Math.hypot(wx, wz);
  const px = Math.hypot(D.sx[D.sx.length - 1][0] - D.sx[0][0], D.sx[D.sx.length - 1][1] - D.sx[0][1]), full = .34 * Math.min(innerWidth, innerHeight); if (px < 10 || wl < .05) return null;
  const dist = AIMT.type === 'carry' ? 1.5 + Math.min(1, px / full) * 12.5 /* Carry: the pull sets how far he runs it, and so his speed and how far he knocks it */ : Math.min(SIM.MAXLEN - .2, 2 + Math.pow(Math.min(1.25, px / full), 1.15) * 46), ux = wx / wl, uz = wz / wl;
  /* the bend: the furthest the pull strays from its straight line, signed by the side (a point reflection keeps the side, so the ball bows the same way) */
  let dev = 0; for (const q of P) { const ox = q[0] - a[0], oz = q[1] - a[1], cr = (-ux) * oz - (-uz) * ox; if (Math.abs(cr) > Math.abs(dev)) dev = cr; }
  const curve = Math.round(Math.max(-1, Math.min(1, -dev / Math.max(1, wl) * 2.0)) * 10) / 10, typ = AIMT.type, crv = Math.abs(curve) < .2 ? 0 : curve;
  if (typ === 'shot' && ST.S && ST.S.ball) { const B = ST.S.ball, gz = .4;
    if (uz > .05) { const need = (gz - B[1]) / uz, cap = SIM.MAXLEN - .2, d = Math.min(cap, Math.max(need, dist)); return { dx: Math.round(ux * d * 100) / 100, dz: Math.round(uz * d * 100) / 100, curve: crv, type: typ }; }
    const tx = Math.max(-3.4, Math.min(3.4, B[0] + ux * Math.abs(gz - B[1]))); return { dx: Math.round((tx - B[0]) * 100) / 100, dz: Math.round((gz - B[1]) * 100) / 100, curve: crv, type: typ }; }
  return { dx: Math.round(ux * dist * 100) / 100, dz: Math.round(uz * dist * 100) / 100, curve: crv, type: typ }; };
const prevRb = flat('#F4EEE6', .7); const prevG = new THREE.Group(); scene.add(prevG); const prevM = new THREE.LineBasicMaterial({ color: '#F4EEE6', transparent: true, opacity: .95, depthTest: false }), prevDot = new THREE.Mesh(new THREE.RingGeometry(.55, .8, 32), flat('#F4EEE6', .95)); prevDot.rotation.x = -Math.PI / 2; prevDot.renderOrder = 8;
/* the carry preview: a dot where each touch lands, and a ring on any defender who can get to a touch before he does */
const carryG = new THREE.Group(); scene.add(carryG); const cTouch = flat('#FFD27A', .95), cThreat = flat('#E8622C', .9);
function carryMarks(o) { for (const m of carryG.children) m.geometry.dispose(); carryG.clear(); if (!o || !ST.M) return; const PH = G.PH, M = ST.M, S = ST.S, h = ST.res ? ST.res.h : M.carrier, B = o.B, T = o.T;
  let dn = 9; for (const d of S.D) dn = Math.min(dn, Math.hypot(d[0] - B[0], d[1] - B[1]));
  const dr = PH.dribblePlan(B, T, (M.AP && M.AP[h]) || PH.AVG, dn < 4 ? (4 - dn) / 4 : 0, !!M.wet, o.bc ? { ctrl: o.bc, bend: o.bend } : {}), hit = new Set();
  dr.touches.forEach((t0, k) => { const t1 = k + 1 < dr.touches.length ? dr.touches[k + 1] : dr.T, q = PH.dribbleAt(dr, (t0 + t1) / 2), s = Math.min(dr.d, q.s + q.ahead), w = PH.carryPt(dr, s), p = [B[0] + w[0], B[1] + w[1]];
    const dot = new THREE.Mesh(new THREE.CircleGeometry(dr.heavy ? .5 : .35, 20), cTouch); dot.rotation.x = -Math.PI / 2; dot.position.set(p[0], .05, p[1]); dot.renderOrder = 9; carryG.add(dot);
    S.D.forEach((d, j) => { if (PH.reachTime((M.DP && M.DP[j]) || PH.AVG, d, (S.Dv && S.Dv[j]) || [0, 0], p, .7, M.wet ? PH.SURF.wet : PH.SURF.dry) < t0 + (t1 - t0) / 2) hit.add(j); }); });
  for (const j of hit) { const r = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 32), cThreat); r.rotation.x = -Math.PI / 2; r.position.set(S.D[j][0], .06, S.D[j][1]); r.renderOrder = 9; carryG.add(r); } return dr; }
function preview() { carryMarks(null); for (const m of prevG.children) if (m !== prevDot) m.geometry.dispose(); prevG.clear(); let path = null; ST.reach = null; const A = aimNow(); if (!A) return; const B = ST.S.ball, T = [B[0] + A.dx, B[1] + A.dz], L = Math.hypot(A.dx, A.dz);
  const carry = (A.type === 'carry' || (A.type === 'auto' && L <= near)) && T[1] <= -.5; const bc = carry && A.type === 'carry' && A.curve ? [(T[0] - B[0]) / 2 + (T[1] - B[1]) * A.curve * .35, (T[1] - B[1]) / 2 - (T[0] - B[0]) * A.curve * .35] : null, cdr = carryMarks(carry ? { B, T, bc, bend: Math.abs(A.curve || 0) } : null); let pts; if (carry) pts = cdr && cdr.poly ? cdr.poly.P.map(q => [B[0] + q[0], .05, B[1] + q[1]]) : [[B[0], .05, B[1]], [T[0], .05, T[1]]]; /* a smooth bent path when he steers it */ else { const r = SIM.fly({ mates: [], defs: [], wind: ST.M.wind || [0, 0] }, B, SIM.clean({ pts: [B, T], aim: A }), { path: 1 }); path = r.path || []; pts = path.filter((q, i) => i % 3 === 0).map(q => [q[0], Math.max(.05, q[1]), q[2]]); }
  if (pts.length < 2) return; const g = new THREE.BufferGeometry().setFromPoints(pts.map(q => new THREE.Vector3(q[0], q[1], q[2]))), ln = new THREE.Line(g, prevM); ln.renderOrder = 8; prevG.add(ln);
  const rb = new THREE.Mesh(ribbon(pts.map(q => [q[0], q[2]]), .13, .03), prevRb); rb.renderOrder = 8; prevG.add(rb); /* its track on the grass, thick enough to read on a phone */
  const ak = $('types').dataset.auto || A.type; prevDot.position.set(T[0], .04, T[1]); prevG.add(prevDot); $('types').dataset.auto = A.type === 'auto' ? (carry ? 'carry' : T[1] > -.5 ? 'driven' : L > 32 ? 'lofted' : 'ground') : ''; const kk = $('types').dataset.auto || A.type, col = TCOL[kk] || '#F4EEE6'; prevM.color.set(col); prevRb.color.set(col); prevDot.material.color.set(col);
  document.querySelectorAll('#types button').forEach(x => x.classList.toggle('auto', x.dataset.t === kk)); if (path && path.length > 1) guides(path); }
/* light guides on a planned ball: a thin ring on each defender who can get to it while it is low enough to play, and for a shot the
   keeper's line to where it crosses the goal line (who could get there, not what will happen) */
const gRing = flat('#F4EEE6', .35), gKr = flat('#7FB8E8', .45), gKeep = new THREE.LineBasicMaterial({ color: '#7FB8E8', transparent: true, opacity: .5, depthTest: false });
function guides(path) { const PHm = G.PH, M = ST.M, S = ST.S, surf = M.wet ? PHm.SURF.wet : PHm.SURF.dry, hit = new Set();
  for (let i = 12; i < path.length; i += 12) { const q = path[i]; if (q[1] > 2.3) continue; S.D.forEach((d, j) => { if (hit.has(j)) return; if (PHm.reachTime((M.DP && M.DP[j]) || PHm.AVG, d, (S.Dv && S.Dv[j]) || [0, 0], [q[0], q[2]], .7, surf) < i / 120) hit.add(j); }); }
  ST.reach = hit.size;
  for (const j of hit) { const r = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.2, 32), gRing); r.rotation.x = -Math.PI / 2; r.position.set(S.D[j][0], .055, S.D[j][1]); r.renderOrder = 9; prevG.add(r); }
  const e = path[path.length - 1]; let gx = null; for (let i = 1; i < path.length; i++) if (path[i - 1][2] < 0 && path[i][2] >= 0) { gx = [path[i][0], path[i][1]]; break; }
  if (gx && Math.abs(gx[0]) < 5 && gx[1] < 3) { const K = S.K, gm = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(K[0], .06, K[1]), new THREE.Vector3(gx[0], Math.max(.06, gx[1]), 0)]), ln = new THREE.Line(gm, gKeep); ln.renderOrder = 9; prevG.add(ln);
    const r = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.2, 32), gKr); r.rotation.x = -Math.PI / 2; r.position.set(K[0], .055, K[1]); r.renderOrder = 9; prevG.add(r); } else if (e && e[2] > 0 && hit.size === 0) { /* off target: nothing to mark */ } }
const tapOk = e => !e.target.closest || !e.target.closest('#goPlay,button,.card,#review,#types,#peek,#plan,#lyP');
addEventListener('pointerdown', e => { if ((ST.phase !== 'live' && ST.phase !== 'plan') || ST.waitTo != null || document.querySelector('.card.on') || D.on || !tapOk(e) || !canAim()) return; const p = onPitch(e); if (!p) return; peek(false); clearPlan();
  ST.aimAt = 0; ST.phase = 'draw'; CAM.to = { pos: cam.position.clone(), tgt: CAM.look.clone() }; /* the view holds still while he aims, so the pull reads true on the grass */ D.on = true; ST.aim0 = ST.clock; ST.evP = null; ST.pvAt = -9; ST.pvMem = {}; D.id = e.pointerId; D.pts = [p]; D.sx = [[e.clientX, e.clientY]]; D.t0 = e.timeStamp; tip('');
  const k = $('knob'); k.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; k.classList.add('on'); e.preventDefault(); }, { passive: false });
addEventListener('pointermove', e => { if (!D.on || e.pointerId !== D.id) return; const p = onPitch(e); if (!p) return; if (ST.typeLock) ST.typeLock = false; D.pts.push(p); D.sx.push([e.clientX, e.clientY]); if (D.pts.length > 200) { D.pts.splice(1, 1); D.sx.splice(1, 1); }
  $('knob').style.transform = `translate(${e.clientX}px,${e.clientY}px)`; preview(); }, { passive: true });
const up = e => { if (!D.on || e.pointerId !== D.id) return; D.on = false; $('knob').classList.remove('on'); if (e.type === 'pointerup') D.sx.push([e.clientX, e.clientY]); const A = e.type === 'pointerup' ? aimNow() : null; for (const m of prevG.children) if (m !== prevDot) m.geometry.dispose(); prevG.clear(); carryMarks(null);
  if (!canAim()) return;
  if (A && ST.frozen) { ST.phase = 'plan'; ST.plan = { A }; preview(); planRead(); planUI(); return; }
  if (A) { const L = { aim: A, t: Math.round(ST.clock * 10) / 10, hold: Math.max(0, Math.round((ST.clock - (ST.aim0 || ST.clock)) * 10) / 10) }; if (ST.pvMem && ST.pvMem.A) L.read = { dx: ST.pvMem.A.dx, dz: ST.pvMem.A.dz }; submit(L); } else { ST.phase = 'live'; } };
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, up);
addEventListener('blur', () => { if (D.on) { D.on = false; $('knob').classList.remove('on'); prevG.clear(); carryMarks(null); ST.phase = 'live'; } });
/* the plan while frozen: the pull stays on the grass with its flight, its target and who can get to it; switching the ball type redraws it
   for the same pull and never moves the clock. Go commits it. */
function clearPlan() { if (!ST.plan) return; ST.plan = null; ST.evP = null; for (const m of prevG.children) if (m !== prevDot) m.geometry.dispose(); prevG.clear(); carryMarks(null); if (ST.phase === 'plan') ST.phase = 'live'; planUI(); }
function planUI() { const fz = (ST.phase === 'live' || ST.phase === 'plan') && ST.frozen && ST.waitTo == null; $('plan').classList.toggle('on', fz); $('goKick').style.display = ST.plan ? '' : 'none'; if (!ST.plan) $('planTxt').textContent = fz ? 'Time stopped. Pull to aim' : ''; if (fz) tip(''); }
/* v2: how far he has to turn to carry that way, from the way he faces now */
function turnV2(h, A) { const a = ST.W.A[h], hd = a.h || [0, 1], L = Math.hypot(A.dx, A.dz) || 1, c = (hd[0] * A.dx + hd[1] * A.dz) / L / (Math.hypot(hd[0], hd[1]) || 1); return { turn: Math.acos(Math.max(-1, Math.min(1, c))) / Math.PI, weak: false }; }
const KIND = { carry: 'Turn and run', ground: 'Ground pass', through: 'Through ball', shot: 'Shot', driven: 'Driven', lofted: 'Lofted', chip: 'Chip', pass: 'Pass' };
function planRead() { const P = ST.plan; if (!P) return; const A = aimNow() || P.A; P.A = A; const M = ST.M, V2 = v2on(), h = V2 ? ST.W.h : ST.res.h, T = ST.T0 + ST.clock, B = V2 ? ST.S.ball : ST.S.A[h]; if (!B || h < 0) return; const E = [B[0] + A.dx, B[1] + A.dz], kind = ($('types').dataset.auto || A.type);
  ST.evP = V2 ? null : RU.LIVE.build(M, ST.ev, h, T, A, T, null); const O = G.options(M, T, ST.ev, h); let best = null, bd = 7;
  for (const o of O.list) { if (!o.target || (kind === 'carry') !== (o.kind === 'carry')) continue; const e = Math.hypot(o.target[0] - E[0], o.target[1] - E[1]); if (e < bd) { bd = e; best = o; } }
  const shot = A.type === 'shot' || kind === 'shot' || (E[1] > -.5 && Math.abs(E[0]) < 8), sh = shot ? O.list.find(o => o.kind === 'shot') : null; let txt = KIND[kind] || 'Pass';
  if (kind === 'carry') { const how = V2 ? turnV2(h, A) : RU.carryHow(M, ST.ev, h, T, B, E), d = Math.round(Math.hypot(A.dx, A.dz)); txt += `, ${d} m, ${how.turn > .6 ? 'full turn' : how.turn > .3 ? 'half turn' : how.turn > .08 ? 'slight turn' : 'straight on'}${how.weak ? ' onto his weak side' : ''}`; }
  else if (sh) txt = `Shot, ${Math.round(sh.p * 100)} in 100 to score`; else if (best) txt += `, ${best.label}`; else if (kind !== 'carry') txt += ', into space';
  if (best && !sh) txt += `. Likely ${Math.round(best.p * 100)} in 100`; if (kind !== 'carry' && !sh && ST.reach != null) txt += ST.reach ? `. ${ST.reach} of theirs can get to it` : '. Clear of them'; if (best && best.offside) txt += '. Offside'; $('planTxt').textContent = txt; }
function goPlan() { const P = ST.plan; if (!P || !ST.frozen) return; const A = aimNow() || P.A, L = { aim: A, t: Math.round((ST.clock + LEAD) * 10) / 10, hold: LEAD }; ST.plan = null; ST.frozen = false; for (const m of prevG.children) if (m !== prevDot) m.geometry.dispose(); prevG.clear(); carryMarks(null); planUI(); submit(L, LEAD); }
/* the layers panel: off by default and out of the way; it reloads the moment with the chosen layers in the address (?layers=) */
{ const P = $('lyP'), L = $('lyL'); for (const [n, lab, what] of LYR.LIST) { const r = document.createElement('label'); r.title = what; r.innerHTML = `<input type="checkbox" data-n="${n}"${LYR.F[n] ? ' checked' : ''}> ${lab}`; L.appendChild(r); }
  $('lyB').onclick = () => P.classList.toggle('on'); $('lyGo').onclick = () => { const u = new URL(location.href), saved = Object.assign({}, LYR.F);
    L.querySelectorAll('input').forEach(i => { LYR.F[i.dataset.n] = i.checked; }); const sp = LYR.spec(); Object.assign(LYR.F, saved);
    if (sp) u.searchParams.set('layers', sp); else u.searchParams.delete('layers'); location.href = u.toString(); };
  if (LYR.on().length) $('lyB').textContent = 'layers ' + LYR.on().length;
  { const q = new URLSearchParams(location.search); let dev = q.has('layers') || q.has('dev'); try { dev = dev || !!localStorage.getItem('kickDev'); } catch (e) { /* private mode */ } $('lyB').style.display = dev ? '' : 'none'; } }
$('goKick').onclick = goPlan;
document.querySelectorAll('#types button').forEach(b => b.addEventListener('click', () => { const prev = AIMT.type; AIMT.type = b.dataset.t; document.querySelectorAll('#types button').forEach(x => x.classList.toggle('on', x === b)); if (LYR.F.live && D.on && prev !== AIMT.type) ST.typeLock = true; if (ST.phase === 'plan' && ST.plan) { preview(); planRead(); } }));
// ---- a touch played: the rules decide, the view plays it back at full speed ----
/* the points a flight or review must keep in view: where the ball went, the chosen option and the best one (their tags sit above them) */
function keyPts(d) { const P = []; const o = id => d.opts.find(q => q.id === id); for (const q of [o(d.chosen), o(d.best)]) if (q && q.target) P.push(q.target); if (d.path && d.path.length) { const e = d.path[d.path.length - 1]; P.push([e[0], e.length > 2 ? e[2] : e[1]]); } return P; }
function submit(line, lead = 0) { if (v2on()) return submitV2(line, lead); ST.plan = null; ST.frozen = false; ST.waitTo = null; ST.rate = 1; $('plan').classList.remove('on'); const lines = [...ST.lines, line], res = RU.play(ST.M, lines, { path: true, pro: proOn() }), d = res.dec[res.dec.length - 1]; if (!d) return;
  ST.lines = lines; ST.prevRes = ST.res; ST.res = res; ST.ev = res.ev; ST.d = d; ST.phase = 'anim'; ST.spin = 0; const ts = d.t + d.w, tNow = ST.T0 + ST.clock, dead = d.out === 'closed' || d.out === 'time';
  /* start from the picture already on screen so going from 10% time to full speed does not jump a body back or forward */
  tip(''); ST.anim = { t0: performance.now(), ts, dur: dead ? 0 : d.dur || 0, path: d.path, d, lead: dead ? 0 : Math.max(0, ts - tNow), from: dead ? 0 : Math.max(0, tNow - ts) }; frameCam(false, keyPts(d));
  trailM.color.set(TCOL[d.strike && d.strike.tech] || '#E8622C'); }
function tick(now, dt) { const A = ST.anim; if (!A) return; const k0 = (now - A.t0) / 1000 - (A.lead || 0) + (A.from || 0); if (k0 < 0) { pose(A.ts + k0, dt); leanPose(); plantAll(); return; } /* the lead in: he shapes up while play runs on */ const k = Math.min(A.dur, k0); let over = null;
  if (A.path) { const n = Math.max(0, Math.min(A.path.length - 1, Math.floor(k * 120))), p = A.path[n]; over = p; if (n !== A.tn) { A.tn = n; setTrail(A.path, n); } }
  pose(A.ts + k, dt, over); leanPose(); strikePose(A, k); plantAll(); if (over) { ball.rotation.x += dt * (6 + (ST.spin || 0)); ball.rotation.z += dt * (ST.spin || 0) * .5; if (ST.spin) ST.spin *= .97; }
  if (A.d.kx != null && A.dur && ST.keeper && loaded) { const S = ST.S, u = k / A.dur; ST.keeper.root.position.x = S.K[0] + (A.d.kx - S.K[0]) * u; if (A.d.kd && u > .6 && !A.dv) { A.dv = 1; ST.keeper.diving = true; ST.keeper.play(A.d.kd > 0 ? 'dive_L' : 'dive_R', { once: true }); } }
  /* the defenders' contacts on the ball: a stretch, a slide, a deflection, a miss, each shown where it happened */
  if (A.d.touches) for (const q of A.d.touches) if (!q.shown && q.t <= k) { q.shown = 1; touchMark(q); }
  if (k < A.dur || A.done) return; A.done = true; setTimeout(() => { ST.anim = null; if (ST.keeper) ST.keeper.diving = false;
    if (ST.mode === 'tut') { endMark(ST.d); setTimeout(tutAfter, 420); return; } /* a lesson reads every touch: pass, try again or play on */
    /* keep the move flowing: an open next touch skips the coach card and goes straight on */
    if (ST.res.end === 'open' && ST.mode !== 'big' && (ST.mode === 'eleven' || !proOn())) { endMark(ST.d); setTimeout(() => { clearLanes(); nextTouch(); }, 380); } else if (ST.mode === 'eleven') { endMark(ST.d); setTimeout(() => elevenEnd(), 500); } else review(); }, 320); }
/* a defender's contact, shown with no words: a ring where it happened, a puff of turf, the ball's extra spin, and his body leaning into a stretch or down into a slide */
const PUFF = new THREE.SphereGeometry(.3, 10, 8);
function touchMark(q) { const col = q.kind === 'miss' ? 0xffffff : q.kind === 'won' ? 0xE8622C : 0xF2C94C, g = new THREE.Mesh(new THREE.RingGeometry(.55, .75, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .9, side: THREE.DoubleSide }));
  g.rotation.x = -Math.PI / 2; g.position.set(q.at[0], .03, q.at[2]); scene.add(g); const f = new THREE.Mesh(PUFF, new THREE.MeshBasicMaterial({ color: 0xdfe8d0, transparent: true, opacity: q.kind === 'miss' ? 0 : .7 })); f.position.set(q.at[0], Math.max(.15, q.at[1]), q.at[2]); scene.add(f);
  const t0 = performance.now(), P = ST.def && ST.def[q.j]; if (P) P.lean = { t0, at: q.at, amt: q.how === 'slide' ? 1.2 : q.how === 'stretch' ? .55 : q.how === 'head' ? -.25 : .3, low: q.how === 'slide' };
  if (q.kind === 'deflect' || q.kind === 'poor') ST.spin = 30;
  const fade = () => { const u = (performance.now() - t0) / 1400; if (u >= 1) { scene.remove(g, f); g.geometry.dispose(); g.material.dispose(); f.material.dispose(); return; } g.material.opacity = .9 * (1 - u); g.scale.setScalar(1 + u * .6); f.scale.setScalar(1 + u * 3); f.material.opacity *= .93; requestAnimationFrame(fade); }; fade(); }
/* the striker's body follows the sim skeleton at the strike: hips to the strike, torso lean, a lower head in a lean */
function strikePose(A, k) { const K = A.d.skel, P = K && ST.att && ST.att[K.h]; if (!P) return; if (k > .45) { if (!A.sr) { A.sr = 1; P.root.rotation.x = 0; } return; } const e = Math.sin(Math.PI * Math.min(1, k / .45)), r = P.root; r.rotation.order = 'YXZ'; r.rotation.y = K.hips; r.rotation.x = (.12 + Math.max(0, K.lean)) * e; }
function leanPose() { if (!ST.def) return; const now = performance.now(); for (const P of ST.def) { const L = P && P.lean; if (!L) continue; const u = (now - L.t0) / 700; if (u >= 1) { P.lean = null; P.root.rotation.x = 0; P.root.position.y = 0; continue; }
    const e = Math.sin(Math.PI * Math.min(1, u * 1.4)), r = P.root; r.rotation.order = 'YXZ'; r.rotation.y = Math.atan2(L.at[0] - r.position.x, L.at[2] - r.position.z); r.rotation.x = (L.low ? 1.35 : L.amt) * e; r.position.y = 0; } plantAll(); }
function show(t, sub, ms = 1800) { const m = $('msg'); m.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); m.classList.add('on'); clearTimeout(show.t); show.t = setTimeout(() => m.classList.remove('on'), ms); }
// ---- the coach's read: every lane from where he struck it, its value, the one he took, and the two scores ----
const lanes = new THREE.Group(); scene.add(lanes); const tags = [];
function clearLanes() { for (const m of lanes.children) m.geometry.dispose(); lanes.clear(); tags.length = 0; $('tags').innerHTML = ''; }
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const pct = v => String(Math.max(0, Math.min(100, Math.round(v * 100))));
const proOn = () => ST.mode === 'big' || (ST.pro && ST.mode !== 'daily' && ST.mode !== 'tut');
function lane3(from, tgt, col, w, op, cls, txt) { const m = new THREE.Mesh(ribbon([from, tgt], w, .03), flat(col, op)); m.renderOrder = 7; lanes.add(m); const dot = new THREE.Mesh(new THREE.CircleGeometry(.42, 24), flat(col, .9)); dot.rotation.x = -Math.PI / 2; dot.position.set(tgt[0], .035, tgt[1]); dot.renderOrder = 7; lanes.add(dot);
  if (txt) { const t = document.createElement('div'); t.className = 'tag ' + cls; t.innerHTML = txt; $('tags').appendChild(t); tags.push({ el: t, p: new THREE.Vector3(tgt[0], 0, tgt[1]) }); } }
/* pro and big moments: the ball he played against the best the search found (his own when it beat them), and in a big moment the real one */
/* where the ball ended up, on the grass: green when a mate took it, orange when it was lost, a ring when it was carried */
function endMark(d) { const e = d.out === 'pass' && ST.res.ev ? (ST.S && ST.S.A[ST.res.h]) : d.endAt || (d.path && d.path.length ? [d.path[d.path.length - 1][0], d.path[d.path.length - 1][2]] : null); if (!e) return;
  const good = d.out === 'pass' || d.out === 'goal' || d.out === 'carry', m = new THREE.Mesh(new THREE.RingGeometry(.9, 1.3, 40), flat(good ? '#3FA36B' : '#E8622C', .95)); m.rotation.x = -Math.PI / 2; m.position.set(e[0], .04, e[1]); m.renderOrder = 8; lanes.add(m); }
function reviewPro(d) { ST.phase = 'review'; clearLanes(); const from = d.from, mine = d.mine, fb = d.found, bm = ST.mode === 'big' ? ST.big : null, P = [];
  if (mine && mine.target) P.push(mine.target); if (fb && fb.target) P.push(fb.target); if (bm && bm.real) P.push(bm.real.target); frameCam(false, P, bm ? { ang: .9 } : {});
  if (fb && !d.beat) lane3(from, fb.target, '#F4EEE6', .12, .8, 'top', `best ${pct(fb.p)}%`);
  const same = bm && bm.real && mine && d.chosen && Math.hypot(bm.real.target[0] - mine.target[0], bm.real.target[1] - mine.target[1]) < 1.5;
  if (bm && bm.real && !same) lane3(from, bm.real.target, '#3E7CB1', .12, .85, 'real', `real ${pct(bm.real.p)}%`);
  if (mine && d.chosen) lane3(from, mine.kind === 'shot' ? [mine.target[0], -.2] : mine.target, '#E8622C', .2, .95, 'me', `${pct(mine.p)}%`);
  const word = d.out === 'carry' ? 'Carried on' : d.out === 'pass' ? (d.dec >= 85 ? 'Taken in stride' : 'Found him') : endWord(d.out);
  const note = d.touch ? 'Set up touch, not scored.' : d.pace ? `Arrived at ${Math.round(d.pace * 3.6)} km/h.` : '';
  $h('rvTitle', word); $h('rvDec', d.dec); $h('rvExe', d.exe); $h('rvNote', note); endMark(d);
  $('rvGo').textContent = ST.mode === 'big' ? 'Next' : ST.res.end === 'open' ? 'Play on' : 'Next'; $('review').classList.add('on'); }
function review() { const d = ST.d; if (!d.opts) d.opts = []; /* a closed or timed out touch has no options to show */ if (d.mine !== undefined || (proOn() && !d.chosen)) return reviewPro(d); ST.phase = 'review'; clearLanes(); frameCam(false, keyPts(d)); const best = Math.max(...d.opts.map(o => o.value), 1e-6), from = d.from;
  const shown = d.opts.slice().sort((a, b) => b.value - a.value).slice(0, 6); if (d.chosen && !shown.some(o => o.id === d.chosen)) shown.push(d.opts.find(o => o.id === d.chosen));
  for (const o of shown) { if (!o) continue; const r = o.value / best, me = o.id === d.chosen, tgt = o.kind === 'shot' ? [o.target[0], -.2] : o.target;
    const col = me ? '#E8622C' : new THREE.Color('#6f7b85').lerp(new THREE.Color('#f4eee6'), r).getStyle(), m = new THREE.Mesh(ribbon([from, tgt], me ? .2 : .07 + .12 * r, .03), flat(col, me ? .95 : .35 + .5 * r)); m.renderOrder = me ? 7 : 6; lanes.add(m);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(me ? .45 : .32, 24), flat(col, .9)); dot.rotation.x = -Math.PI / 2; dot.position.set(tgt[0], .035, tgt[1]); dot.renderOrder = 7; lanes.add(dot);
    if ((innerHeight > innerWidth || d.opts.length > 5) && !me && o.id !== d.best && o.value < .6 * best) continue; /* a tidy review: the ball played, the best and the close calls */
    const t = document.createElement('div'); t.className = 'tag' + (me ? ' me' : '') + (o.id === d.best ? ' top' : ''); t.innerHTML = `${o.offside ? 'offside ' : ''}${pct(o.p)}%`; $('tags').appendChild(t); tags.push({ el: t, p: new THREE.Vector3(tgt[0], 0, tgt[1]) }); }
  const word = d.out === 'carry' ? 'Carried on' : d.out === 'pass' ? (d.dec >= 85 ? 'Taken in stride' : 'Found him') : endWord(d.out);
  $h('rvTitle', word); $h('rvDec', d.dec); $h('rvExe', d.exe); $h('rvNote', d.pace ? `Arrived at ${Math.round(d.pace * 3.6)} km/h.` : ''); endMark(d);
  $('rvGo').textContent = ST.res.end === 'open' ? 'Play on' : 'Next'; $('review').classList.add('on'); }
$('goPlay').onclick = e => { e.stopPropagation(); playOn(); };
$('rvGo').onclick = () => { $('review').classList.remove('on'); if (ST.mode === 'big') bigEnd(); else if (ST.res.end === 'open') nextTouch(); else if (ST.mode === 'eleven') elevenEnd(); else finish(); };
// ---- awareness: run arrows on the grass, mates off screen at the edges, pressure on the carrier, and (not in pro) a glance hint on the open men ----
const runG = new THREE.Group(); scene.add(runG); const runM = flat('#F4EEE6', .55), runHot = flat('#E8622C', .75); let awT = 0;
const edge = [...Array(11)].map(() => { const d = document.createElement('div'); d.className = 'edge'; d.innerHTML = '<i></i><span></span>'; $('aware').appendChild(d); return d; });
const tag = [...Array(11)].map(() => { const d = document.createElement('div'); d.className = 'tag'; d.textContent = 'checking'; d.style.display = 'none'; $('aware').appendChild(d); return d; });
const evL = () => ((D.on || ST.plan) && ST.evP) || ST.ev; /* labels and arrows read the events the bodies are posed from (the aim preview while he aims) */
const hint = [...Array(3)].map(() => { const d = document.createElement('div'); d.className = 'hint'; $('aware').appendChild(d); return d; });
function arrow(a, b, m) { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1.2) return; const ux = dx / L, uz = dz / L, e = [b[0] - ux * .9, b[1] - uz * .9];
  const s = new THREE.Mesh(ribbon([a, e], .16, .025), m); s.renderOrder = 6; runG.add(s); const g = new THREE.BufferGeometry(), px = -uz, pz = ux;
  g.setAttribute('position', new THREE.Float32BufferAttribute([b[0], .026, b[1], e[0] + px * .5, .026, e[1] + pz * .5, e[0] - px * .5, .026, e[1] - pz * .5], 3)); const h = new THREE.Mesh(g, m); h.renderOrder = 6; runG.add(h); }
function aware(now) { if (ST.phase !== 'live' && ST.phase !== 'plan' && ST.phase !== 'draw') $('plan').classList.remove('on'); const ready = ST.phase === 'ready', play = ST.phase === 'live' || ST.phase === 'draw' || ST.phase === 'plan', on = (ready || play) && ST.S && ST.M && !document.querySelector('.card.on');
  $('aware').style.display = on ? '' : 'none'; $('aware').classList.toggle('ready', !!ready); $('peek').style.display = play && ST.phase === 'live' ? '' : 'none'; $('types').classList.toggle('live', !!play); runG.visible = !!play; if (!on) return;
  const S = ST.S, M = ST.M, T = S.T, h = S.h, b = S.ball;
  /* pressure on the carrier: the ring warms and tightens as the nearest man closes; in the ready wide shot it stays bright so ownership reads from overhead */
  let dn = 99; for (const q of S.D) dn = Math.min(dn, Math.hypot(q[0] - b[0], q[1] - b[1])); const pr = ready ? 0 : Math.max(0, Math.min(1, (8 - dn) / 6));
  ring.material.color.set('#F4EEE6').lerp(new THREE.Color('#E8622C'), pr); ring.material.opacity = ready ? .7 + .25 * Math.sin(now / 350) : .5 + .4 * pr * (.5 + .5 * Math.sin(now / (300 - 180 * pr))); ring.scale.setScalar(ready ? 1.85 : 1.25 - .3 * pr);
  if (ready) { hint.forEach(d => d.style.display = 'none'); edge.forEach(d => d.style.display = 'none'); tag.forEach(d => d.style.display = 'none'); }
  if (play && now - awT > 200) { awT = now; for (const m of runG.children) m.geometry.dispose(); runG.clear();
    /* runs telegraphed: a mate's run shows from just before he goes until he arrives, the one in behind in orange */
    M.A.forEach((a, i) => { if (i === h || a.run.type === 'hold' || !a.run.dur) return; const r = a.run; const back = G.checkingBack(M, evL(), i, T); if (!back && (T < r.d0 - .9 || T > r.d0 + r.dur - .2)) return; const p = S.A[i]; if (back) { arrow(p, [p[0] * .9 + b[0] * .1, Math.min(p[1], G.lineOf(S) - 1.2)], runM); return; } const e = [a.x + r.vx * r.dur, a.z + r.vz * r.dur]; arrow(p, e, r.type === 'behind' || r.type === 'thirdman' ? runHot : runM); });
    /* glance hints: the useful passes, one per man, open or tight, on the man himself */
    const H = []; if (!proOn() && h >= 0) { const E = G.options(M, T, ST.ev, h), seen = new Set();
      for (const o of E.list.filter(o => o.kind === 'pass' && !o.offside && o.p >= .45).sort((x, y) => y.value - x.value)) { if (o.to == null || seen.has(o.to)) continue; seen.add(o.to); H.push(o); if (H.length >= 3) break; } }
    hint.forEach((d, k) => { const o = H[k]; d.style.display = o ? '' : 'none'; if (!o) return; d.dataset.to = o.to; d.className = 'hint ' + (o.p >= .7 ? 'open' : 'tight'); d.textContent = o.p >= .7 ? 'open' : 'tight'; }); }
  const W = innerWidth, Ht = innerHeight;
  /* the ball and the man on it: screen-space ring + carrier pointer; larger in the ready wide shot so ownership is obvious from overhead */
  pv.set(b[0], SIM.R, b[1]).project(cam); $('bmk').style.transform = `translate(${(pv.x * .5 + .5) * W}px,${(-pv.y * .5 + .5) * Ht}px)`; $('bmk').style.borderColor = pr > .5 ? '#E8622C' : '#F4EEE6'; $('bmk').style.display = '';
  if (h >= 0 && S.A[h]) { pv.set(S.A[h][0], 2.4, S.A[h][1]).project(cam); $('cmk').style.transform = `translate(${(pv.x * .5 + .5) * W}px,${(-pv.y * .5 + .5) * Ht - (ready ? 18 : 14)}px)`; $('cmk').style.display = ''; } else $('cmk').style.display = 'none';
  if (ready) return; /* ready only needs ownership markers; no run arrows, hints or edge chevrons */
  const placed = []; hint.forEach(d => { if (d.style.display === 'none') return; const p = S.A[+d.dataset.to]; if (!p) return; pv.set(p[0], 2.3, p[1]).project(cam);
    if (!(pv.z < 1 && Math.abs(pv.x) < .95 && pv.y > -.8 && pv.y < .95)) { d.style.visibility = 'hidden'; return; }
    const x = (pv.x * .5 + .5) * W, y0 = (-pv.y * .5 + .5) * Ht, tw = d.offsetWidth || 48, th = d.offsetHeight || 18;
    const hits = y => placed.some(q => Math.abs(q.x - x) < (q.w + tw) / 2 - 2 && Math.abs(q.y - y) < (q.h + th) / 2 + 2);
    let y = y0; if (hits(y)) y = y0 - (th + 6); if (hits(y)) y = y0 + (th + 8); if (hits(y)) { d.style.visibility = 'hidden'; return; }
    d.style.visibility = ''; d.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; placed.push({ x, y, w: tw, h: th }); });
  /* mates off screen: a chevron at the edge pointing at him, with his run if he has one */
  /* only the three that matter most: men making a run first, then the nearest */
  const offs = []; S.A.forEach((p, i) => { const a = M.A[i]; if (!p || i === h || !a || a.role === 'GK') return; pv.set(p[0], 1, p[1]).project(cam); const sx = (pv.x * .5 + .5) * W, sy = (-pv.y * .5 + .5) * Ht;
    if (pv.z <= 1 && sx > 26 && sx < W - 26 && sy > 26 && sy < Ht - 26) return; const back = G.checkingBack(M, evL(), i, T), run = back || (a.run.type !== 'hold' && T >= a.run.d0 - .9 && T <= a.run.d0 + a.run.dur); offs.push([i, (run ? 0 : 100) + Math.hypot(p[0] - b[0], p[1] - b[1])]); });
  const top3 = new Set(offs.sort((x, y) => x[1] - y[1]).slice(0, 3).map(x => x[0]));
  edge.forEach((d, i) => { const p = S.A[i], a = M.A[i]; if (!top3.has(i)) { d.style.display = 'none'; return; } pv.set(p[0], 1, p[1]).project(cam);
    const behind = pv.z > 1, m = 26;
    let vx = pv.x, vy = -pv.y; if (behind) { vx = -vx; vy = Math.abs(vy) + 1; } const k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(vx * W / 2)), (Ht / 2 - m) / Math.max(1e-3, Math.abs(vy * Ht / 2)));
    const x = W / 2 + vx * W / 2 * k, y = Math.min(Ht - m - 60, Math.max(m + 50, Ht / 2 + vy * Ht / 2 * k)); d.style.display = ''; d.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
    d.firstChild.style.transform = `rotate(${Math.atan2(vy, vx) * 180 / Math.PI}deg)`; const lb = G.runLabel(M, evL(), i, T); d.classList.toggle('run', lb.hot); d.lastChild.textContent = lb.text; });
  /* on screen: a mate checking back onside gets a tag over his head (the edge chevrons only cover men off screen) */
  tag.forEach((d, i) => { const p = S.A[i], a = M.A[i]; if (!p || !a || i === h || a.role === 'GK' || a.run.type === 'hold' || !G.checkingBack(M, evL(), i, T)) { d.style.display = 'none'; return; } pv.set(p[0], 2.2, p[1]).project(cam);
    if (!(pv.z < 1 && Math.abs(pv.x) < .97 && Math.abs(pv.y) < .97)) { d.style.display = 'none'; return; } d.style.display = ''; d.style.transform = `translate(${(pv.x * .5 + .5) * W}px,${(-pv.y * .5 + .5) * Ht}px) translate(-50%,-100%)`; }); }
// ---- the end of a move, the daily, free play and the local stats ----
/* the end in words; a ball out over our own line is their corner, not a goal kick */
function endWord(k) { const W = ST.W, at = W && W.event && W.event.at; if (k === 'goalkick' && at && at[1] < -60) return 'Corner to them'; return RU.WORD[k] || (k ? 'Move over' : ''); }
const SAVE = 'kick.v2'; const prog = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || { daily: {}, stats: {}, free: { n: 0, dec: 0, exe: 0 } }; } catch (e) { return { daily: {}, stats: {}, free: { n: 0, dec: 0, exe: 0 } }; } };
const save = p => { try { localStorage.setItem(SAVE, JSON.stringify(p)); } catch (e) { /* private mode */ } };
function tally(p, M, res) { const d = res.dec[0]; if (!d) return; const s = p.stats[M.phase] = p.stats[M.phase] || {}; const k = d.label || 'nothing'; s[k] = (s[k] || 0) + 1; }
function pickShare(p, phase, label) { const s = p.stats[phase] || {}, n = Object.values(s).reduce((a, b) => a + b, 0); return n >= 5 ? Math.round(100 * (s[label] || 0) / n) : null; }
const elevenTally = () => { const g = ST.goals || 0, n = ST.poss || 0; return n ? (g === 1 ? '1 goal in ' + n : g + ' goals in ' + n) : 'Build and score'; };
function eleven(fresh) { ST.mode = 'eleven'; if (fresh) { ST.goals = 0; ST.poss = 0; } else { ST.goals = ST.goals || 0; ST.poss = ST.poss || 0; }
  const p = prog(); p.eleven = p.eleven || { n: 0, goals: 0, seed: 0 }; ST.seed = ((p.eleven.seed || (Date.now() % 1e6)) + 1) >>> 0; p.eleven.seed = ST.seed; save(p);
  startMoment(G.eleven(ST.seed, { difficulty: ST.diff })); }
function elevenEnd() { const p = prog(), r = ST.res; ST.poss = (ST.poss || 0) + 1; if (r.end === 'goal') ST.goals = (ST.goals || 0) + 1;
  p.eleven = p.eleven || { n: 0, goals: 0 }; p.eleven.n = (p.eleven.n || 0) + 1; if (r.end === 'goal') p.eleven.goals = (p.eleven.goals || 0) + 1; save(p);
  hideCards(); clearLanes(); $h('endTitle', endWord(r.end)); $('endScores').innerHTML = `<span>Goals<b>${ST.goals}</b></span><span>Possessions<b>${ST.poss}</b></span>`;
  $h('endLine', `${r.dec.length} ${r.dec.length === 1 ? 'touch' : 'touches'}`); $('next').style.display = ''; $('next').textContent = 'Next kick'; $('share').style.display = 'none'; $('end').classList.add('on'); }
function finish() { const p = prog(), r = ST.res, M = ST.M; tally(p, M, r); clearLanes(); const endW = endWord(r.end);
  if (ST.mode === 'daily') { ST.dayLogs = [ST.lines.slice()]; const rec = RU.recordFrom(ST.day, ST.dayLogs); p.daily[ST.day.key] = { rec, logs: ST.dayLogs }; save(p); ST.rec = rec; endCard(rec); return; }
  p.free.n++; p.free.dec += r.decision; p.free.exe += r.execution; save(p); ST.played++; if (p.free.n === 20 && !ST.pro) show('Pro mode unlocked', 'Turn it on from the menu', 2600); proLabel();
  $h('endTitle', endW); $h('endScores', ''); $('endScores').innerHTML = `<span>Decision<b>${r.decision}</b></span><span>Execution<b>${r.execution}</b></span>`;
  $h('endLine', `${r.dec.length} ${r.dec.length === 1 ? 'touch' : 'touches'}`); $('next').style.display = ''; $('next').textContent = 'Next moment'; $('share').style.display = 'none'; $('end').classList.add('on'); }
function endCard(rec) { hideCards(); $h('endTitle', `Daily No. ${rec.no}`);
  const goal = rec.end === 'goal' ? `<span>Goal<b>1</b></span>` : '';
  $('endScores').innerHTML = `<span>Chances<b>${rec.score}</b></span>` + goal;
  $h('endLine', 'New daily tomorrow'); $('next').style.display = 'none'; $('share').style.display = ''; $('end').classList.add('on'); }
function shareText(rec) { return `${RU.share(rec)}\n${location.origin + location.pathname}`; }
function daily() { const key = CORE.dateKey(), p = prog(); ST.mode = 'daily'; ST.day = RU.daily(key); ST.dayLogs = [];
  if (p.daily[key]) { ST.rec = p.daily[key].rec; endCard(ST.rec); return; } startMoment(ST.day.moments[0]); }
function free() { ST.mode = 'free'; const p = prog(); ST.played = ST.played || 0; ST.seed = ((p.free.seed || (Date.now() % 1e6)) + 1) >>> 0; p.free.seed = ST.seed; save(p); startMoment(G.make(ST.seed, { difficulty: ST.diff })); }
$('pDaily').onclick = daily; $('pFree').onclick = () => eleven(true); $('menu').onclick = () => { hideCards(); clearLanes(); $('goPlay').classList.remove('on'); $('review').classList.remove('on'); ST.phase = 'title'; $('title').classList.add('on'); };
$('pDiff').onclick = () => { ST.diff = ST.diff < .3 ? .5 : ST.diff < .7 ? .9 : .1; $('pDiff').textContent = 'Windows ' + (ST.diff < .3 ? 'open' : ST.diff < .7 ? 'normal' : 'tight'); };
$('home').onclick = () => { hideCards(); $('goPlay').classList.remove('on'); ST.phase = 'title'; $('title').classList.add('on'); };
$('share').onclick = async () => { const txt = shareText(ST.rec); try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); show('Copied', '', 1200); } } catch (e) { /* closed */ } };
// ---- the live clock: default is fully frozen until release; ?layers=live is the hybrid (frozen to choose, 10% once the aim is held, 100% on release) ----
/* the opening scan: the camera pulls out over the carrier, his mates and the threats, then it settles on the action */
const SCAN = 1.3, HOLD_RATE = (LYR && LYR.TIME && LYR.TIME.hold) || .1; let followT = 0;
function camLive(dt) { followT -= dt; if (followT > 0) return; followT = (LYR.F && LYR.F.follow) ? .16 : .3; if (ST.peek) frameCam(false, null, { wide: true }); else if (ST.scan < SCAN) frameCam(false, null, { over: true }); else frameCam(false); }
function liveRate(aiming) { return (LYR && LYR.rate) ? LYR.rate({ live: !!LYR.F.live, aiming, validAim: !!(aiming && aimNow()), typeLock: !!ST.typeLock, released: false }) : (LYR.F.live ? HOLD_RATE : 0); }
/* default: the clock stands until he releases (then the plan bar, then Go at full speed). live/tenth: frozen while he picks a type and lines up;
   once a valid aim is held, time runs at a tenth so he can see the press; switching type freezes again until he sets the new line; release is full speed.
   The record only needs the moment he let go, so the rate is a feel and the log stays deterministic. Rate changes start from the picture on screen, no warp */
function live(dt, raw) { if (v2on()) return liveV2(dt, raw); const aiming = ST.phase === 'draw' && D.on; if ((ST.phase !== 'live' && ST.phase !== 'plan' && !aiming) || ST.mode === 'big' && !ST.peek) { ST.rate = 1; if (ST.phase === 'live' && ST.mode === 'big') camLive(dt); return; } if (document.querySelector('.card.on')) return;
  /* after a touch, play runs at full speed until runs settle, then freezes. This has to run even when the live layer is off, or the clock never reaches freezeAt and later touches never get the plan bar */
  if (ST.freezeAt != null && !ST.frozen) { if (ST.T0 + ST.clock >= ST.freezeAt - 1e-9) { ST.clock = ST.freezeAt - ST.T0; ST.frozen = true; ST.freezeAt = null; planUI(); }
    else if (aiming) { ST.frozen = true; ST.freezeAt = null; planUI(); }
    else { ST.scan += dt; camLive(dt); ST.rate = 1; ST.clock += dt; if (ST.T0 + ST.clock >= ST.freezeAt - 1e-9) { ST.clock = ST.freezeAt - ST.T0; ST.frozen = true; ST.freezeAt = null; planUI(); }
      const T = ST.T0 + ST.clock; if ((ST.closeAt != null && T >= ST.closeAt) || T > ST.M.limit) { ST.clock = Math.round(ST.clock * 10) / 10; submit({ pts: [], ms: 0, t: 8 }); return; } pose(T, dt); plantAll(); return; } }
  if (ST.frozen && ST.waitTo == null) { ST.rate = 0; if (ST.phase === 'live' || ST.phase === 'plan' || aiming) { pose(ST.T0 + ST.clock, dt); plantAll(); if (aiming) { preview.n = (preview.n || 0) + 1; if (preview.n % 3 === 0) preview(); } } return; } /* frozen (the default): the clock stands, bodies settle */
  const rate = liveRate(aiming); if (rate <= 0) { ST.rate = 0; if (ST.phase === 'live' || aiming) { pose(ST.T0 + ST.clock, dt); plantAll(); if (aiming) { preview.n = (preview.n || 0) + 1; if (preview.n % 3 === 0) preview(); } } return; }
  if (aiming) ST.aimAt += dt; else { ST.scan += dt; camLive(dt); }
  dt *= rate; ST.rate = rate; if (ST.mode === 'big') return; ST.clock += dt; if (ST.waitTo != null && ST.clock >= ST.waitTo - 1e-9) { ST.clock = ST.waitTo; ST.waitTo = null; planUI(); } const T = ST.T0 + ST.clock; if (aiming && ST.clock - (ST.aim0 || 0) >= RU.LIVE.start && ST.clock - (ST.pvAt || -9) >= RU.LIVE.every) { ST.pvAt = ST.clock; ST.evP = RU.LIVE.build(ST.M, ST.ev, ST.res.h, T, aimNow(), ST.T0 + (ST.aim0 || 0), ST.pvMem); } /* while he holds the aim his mates read it (layers.js preview: the faster re-solve) */
  if ((ST.closeAt != null && T >= ST.closeAt) || T > ST.M.limit) { if (D.on) { D.on = false; $('knob').classList.remove('on'); for (const m of prevG.children) if (m !== prevDot) m.geometry.dispose(); prevG.clear(); carryMarks(null); }
    ST.clock = Math.round(ST.clock * 10) / 10; submit({ pts: [], ms: 0, t: 8 }); return; }
  pose(T, dt); plantAll(); if (aiming) { preview.n = (preview.n || 0) + 1; if (preview.n % 3 === 0) preview(); } }
// ---- big moments: a real situation, what would you do, then the real choice, the best found and how everyone else played it ----
const BIG = { list: KickBig.samples(), local: false };
function bigMenu() { hideCards(); clearLanes(); $('review').classList.remove('on'); ST.phase = 'title'; const L = $('bigList'); L.innerHTML = '';
  BIG.list.forEach((bm, i) => { const b = document.createElement('button'); b.className = 'alt'; b.innerHTML = `${bm.title}<small>${bm.note || ''}</small>`; b.onclick = () => bigPlay(i); L.appendChild(b); });
  $h('bigSrc', BIG.local ? BIG.attr || '' : 'Illustrative moments. Real ones load from a local import.'); $('big').classList.add('on'); }
function bigPlay(i) { ST.mode = 'big'; ST.big = BIG.list[i]; ST.bigI = i; const M = ST.big.M; startMoment(M);
  $h('lvName', 'Big moment'); $h('touch', ST.big.title); $h('state', `${M.stateTxt}. What would you do?`); tip('Pull back to aim, bend the pull to curl it.'); }
function bigEnd() { const bm = ST.big, d = ST.d, J = KickBig.judge(bm), p = prog(); p.big = p.big || {}; const k = d && d.chosen && d.mine ? KickBig.bucket(bm, J, d.mine.target) : 'held it', sp = KickBig.split(p.big, bm.id, k); save(p);
  hideCards(); clearLanes(); $h('endTitle', bm.title); $('endScores').innerHTML = `<span>You<b>${d ? d.dec : 0}</b></span><span>${bm.source === 'illustrative' ? 'The example' : 'The real ball'}<b>${J.realScore == null ? 0 : J.realScore}</b></span>`;
  const n = Object.values(p.big[bm.id]).reduce((a, b) => a + b, 0);
  $h('endLine', n >= 2 ? sp.slice(0, 3).map(s => `${s.pct}% ${s.label}`).join(', ') : '');
  $('next').style.display = ''; $('next').textContent = 'Next big moment'; $('share').style.display = 'none'; $('end').classList.add('on'); }
// ---- the tutorial: short lessons on the same moments and rules (tutorial.js holds the lessons and their checks) ----
const TUT = window.KickTutorial;
function tutMenu() { hideCards(); clearLanes(); $('goPlay').classList.remove('on'); $('review').classList.remove('on'); ST.phase = 'title'; const L = $('tutList'), done = TUT.load().done; L.innerHTML = '';
  TUT.LESSONS.forEach((sc, i) => { const b = document.createElement('button'); b.className = 'alt' + (done[sc.id] ? ' done' : ''); b.innerHTML = `${i + 1}. ${sc.title}<small>${done[sc.id] ? 'Done. ' : ''}${sc.teach}</small>`; b.onclick = () => tutPlay(i); L.appendChild(b); });
  const n = TUT.LESSONS.filter(sc => done[sc.id]).length; $h('tutSub', n ? `${n} of ${TUT.LESSONS.length} done` : 'Short lessons in reading the play'); $('tut').classList.add('on'); }
function tutPlay(i) { ST.mode = 'tut'; ST.tutI = i; const sc = TUT.LESSONS[i]; startMoment(TUT.moment(i));
  $h('lvName', `Tutorial, ${i + 1} of ${TUT.LESSONS.length}`); $h('touch', sc.title); $h('state', sc.line); }
function tutAfter() { const sc = TUT.LESSONS[ST.tutI], J = TUT.judge(sc, ST.M, ST.res); if (J.state === 'open') { clearLanes(); nextTouch(); return; }
  const last = ST.tutI + 1 >= TUT.LESSONS.length; let done = TUT.load().done; if (J.state === 'pass') done = TUT.mark(sc.id).done; const n = TUT.LESSONS.filter(x => done[x.id]).length;
  hideCards(); ST.phase = 'review'; $h('tutTitle', J.state === 'pass' ? 'Passed' : 'Try again'); $h('tutLine', J.line); $h('tutProg', `${n} of ${TUT.LESSONS.length} lessons done`);
  $('tutNext').style.display = J.state === 'pass' && !last ? '' : 'none'; $('tutAgain').textContent = J.state === 'pass' ? 'Play it again' : 'Try again'; $('tutEnd').classList.add('on'); ST.tutJ = J; }
$('pTut').onclick = tutMenu; $('tutBack').onclick = () => { hideCards(); $('goPlay').classList.remove('on'); $('title').classList.add('on'); };
$('tutNext').onclick = () => tutPlay(Math.min(TUT.LESSONS.length - 1, ST.tutI + 1)); $('tutAgain').onclick = () => tutPlay(ST.tutI); $('tutHome').onclick = tutMenu;
$('pBig') && ($('pBig').onclick = bigMenu); $('bigBack').onclick = () => { hideCards(); $('title').classList.add('on'); };
$('next').onclick = () => { if (ST.mode === 'big') bigPlay((ST.bigI + 1) % BIG.list.length); else if (ST.mode === 'eleven') eleven(false); else free(); };
/* pro mode: unlocks after 20 moments, or by this toggle; no windows, any ball valued, compared against the best found */
const proLabel = () => { const p = prog(), n = (p.free.n || 0) + Object.keys(p.daily).length * 3; $('pPro').textContent = 'Pro mode ' + (ST.pro ? 'on' : n >= 20 ? 'off, unlocked' : 'off'); };
{ const p = prog(); ST.pro = !!p.pro; proLabel(); }
$('pPro').onclick = () => { const p = prog(); ST.pro = !ST.pro; p.pro = ST.pro; save(p); proLabel(); };
window.__kick = { tutMenu, tutPlay, tutAfter, TUT, R3, LYR, playOn, goPlan, planRead, clearPlan, preview, nextTouch, POOL, BIG, bigPlay, bigMenu, bigEnd, frameCam, cam, CAM, ST, G, RU, submit, startMoment, daily, free, review, finish, shareText, MV: window.KickMove, ballMesh: ball, ready: () => !!POOL.ok };
// ---- boot: the title over a moment from today; the players load in the background ----
{ const day = RU.daily(CORE.dateKey()); $h('dayNo', `Daily No. ${Math.max(1, day.no)}`); ST.day = day; ST.played = 0; startMoment(day.moments[0]); ST.phase = 'title'; $('goPlay').classList.remove('on'); $('title').classList.add('on'); tip(''); }
ready.then(() => { window.__kickReady = true; }).catch(e => { document.body.dataset.err = String(e); window.__kickReady = true; });
const pv = new THREE.Vector3(); let last = performance.now(); R3.setAnimationLoop(now => { const raw = Math.min(.25, Math.max(0, (now - last) / 1000)), dt = Math.min(.1, raw); last = now; /* the sim runs on raw, drawing and springs on dt */ WIND.t += dt;
  mistMat.uniforms.uT.value = WIND.t;
  if (CAM.to) { /* critically damped spring (omega 5.6): clearer settle from the ready overhead into the action view */ const w = 5.6, h = Math.min(dt, .05); CAM.vp = CAM.vp || new THREE.Vector3(); CAM.vl = CAM.vl || new THREE.Vector3();
    for (const [x, v, g] of [[cam.position, CAM.vp, CAM.to.pos], [CAM.look, CAM.vl, CAM.to.tgt]]) { const ex = x.x - g.x, ey = x.y - g.y, ez = x.z - g.z, e = Math.exp(-w * h);
      const tx = (v.x + w * ex) * h, ty = (v.y + w * ey) * h, tz = (v.z + w * ez) * h; v.set((v.x - w * tx) * e, (v.y - w * ty) * e, (v.z - w * tz) * e); x.set(g.x + (ex + tx) * e, g.y + (ey + ty) * e, g.z + (ez + tz) * e); } if (cam.position.distanceTo(CAM.to.pos) < .03 && CAM.look.distanceTo(CAM.to.tgt) < .03) { cam.position.copy(CAM.to.pos); CAM.look.copy(CAM.to.tgt); CAM.vp.set(0, 0, 0); CAM.vl.set(0, 0, 0); } cam.lookAt(CAM.look); }
  CAM.still = !CAM.to || (cam.position.equals(CAM.to.pos) && CAM.look.equals(CAM.to.tgt));
  live(dt, raw); const bodyDt = ST.frozen || ST.phase === 'anim' || ST.phase === 'ready' || !ST.rate ? dt : dt * ST.rate; for (const p of [ST.keeper, ...ST.att, ...ST.def]) if (p) p.mx.update(bodyDt); tick(now, dt); plantAll();
  ring.visible = ST.phase === 'ready' || ST.phase === 'live' || ST.phase === 'draw' || ST.phase === 'plan'; if (ring.visible && ST.S) { ring.position.x = ST.S.ball[0]; ring.position.z = ST.S.ball[1]; if (ST.phase !== 'ready') ring.material.opacity = .35 + .25 * Math.sin(now / 300); }
  if ((ST.phase === 'live' || ST.phase === 'draw' || ST.phase === 'plan') && ST.closeAt != null) { const left = ST.closeAt - ST.T0 - ST.clock; $('press').style.width = Math.max(0, Math.min(100, left / 4 * 100)) + '%'; $('pressW').style.opacity = 1; } else $('pressW').style.opacity = 0;
  for (const t of tags) { pv.copy(t.p).project(cam); const hw = (t.w = t.w || t.el.offsetWidth || 120) / 2 + 6; t.el.style.transform = `translate(${Math.max(hw, Math.min(innerWidth - hw, (pv.x * .5 + .5) * innerWidth))}px,${(-pv.y * .5 + .5) * innerHeight}px) translate(-50%,-130%)`; }
  aware(now); GFX.frame(dt, now); R3.render(scene, cam); });
resize();
