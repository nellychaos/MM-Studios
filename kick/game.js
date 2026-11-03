// Scout Kick: the view. three.js renders the pitch, the goal, Scout, his teammates, the defenders and the keeper, takes the drawn
// line and plays back the sim's ball path. Nothing here changes a result: KickSim decides it from the stored line, so the replay agrees.
import * as THREE from 'three';
import { GLTFLoader } from '../golf/assets/vendor/three-0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../core/vendor/meshopt_decoder.module.js';
const SIM = window.KickSim, RU = window.KickRules, CORE = window.MMStudios, $ = id => document.getElementById(id);
const lite = /[?&]lowfx=1/.test(location.search);
// ---- renderer, scene, light ----
const R3 = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: 'high-performance' }); R3.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : 2));
R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap; R3.toneMapping = THREE.ACESFilmicToneMapping; R3.toneMappingExposure = 1.0; $('stage').appendChild(R3.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.1, 900);
const SKY = new THREE.Color('#c9d3d8'); scene.background = SKY; scene.fog = new THREE.Fog(SKY, 70, 260);
scene.add(new THREE.HemisphereLight('#dfe7ec', '#46603a', 1.15));
const sun = new THREE.DirectionalLight('#fff1dc', 2.1); sun.position.set(-30, 45, -20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 }); sun.shadow.bias = -0.0004; scene.add(sun, sun.target);
// ---- the pitch: mown stripes and lines drawn into one canvas (the penalty area end, 68 x 52 m) ----
function pitchTex() {
  const W = 2048, H = 1600, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), sx = W / 68, sz = H / 52;
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#4f7a36' : '#5a8a3c'; g.fillRect(0, i * 4 * sz, W, 4 * sz + 1); }
  const img = g.getImageData(0, 0, W, H), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n * .6; } g.putImageData(img, 0, 0);
  // wear in the goalmouth and on the penalty spot
  const wear = (x, z, r, a) => { const gr = g.createRadialGradient(x * sx, z * sz, 0, x * sx, z * sz, r * sx); gr.addColorStop(0, `rgba(120,104,70,${a})`); gr.addColorStop(1, 'rgba(120,104,70,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  wear(34, 49, 4, .45); wear(34, 39, 1.6, .3);
  g.strokeStyle = 'rgba(245,245,238,.92)'; g.lineWidth = 0.12 * sx; const X = x => (x + 34) * sx, Z = z => (z + 50) * sz;  // pitch x -34..34, z -50..2 (goal line z = 0)
  const rect = (x0, z0, x1, z1) => g.strokeRect(X(x0), Z(-z1), (x1 - x0) * sx, (z1 - z0) * sz);
  g.beginPath(); g.moveTo(X(-34), Z(0)); g.lineTo(X(34), Z(0)); g.stroke(); rect(-20.16, 0, 20.16, 16.5); rect(-9.16, 0, 9.16, 5.5);
  g.beginPath(); g.arc(X(0), Z(-11), 9.15 * sx, Math.PI + 0.93, 2 * Math.PI - 0.93); g.stroke(); g.fillStyle = 'rgba(245,245,238,.95)'; g.beginPath(); g.arc(X(0), Z(-11), .14 * sx, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const pitch = new THREE.Mesh(new THREE.PlaneGeometry(68, 52), new THREE.MeshStandardMaterial({ map: pitchTex(), roughness: .95 }));
pitch.rotation.x = -Math.PI / 2; pitch.position.set(0, 0, -24); pitch.receiveShadow = true; scene.add(pitch);
// the surround: a darker ground, low boards, a stand and a tree line in the haze
const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#3f5b2e', roughness: 1 })); outer.rotation.x = -Math.PI / 2; outer.position.y = -.02; scene.add(outer);
const boardC = document.createElement('canvas'); boardC.width = 1024; boardC.height = 64; { const g = boardC.getContext('2d'); g.fillStyle = '#16130f'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#E8622C'; g.font = '800 34px Barlow, sans-serif'; for (let i = 0; i < 4; i++) g.fillText('MM STUDIOS', 30 + i * 256, 44); }
const bt = new THREE.CanvasTexture(boardC); bt.colorSpace = THREE.SRGBColorSpace; bt.wrapS = THREE.RepeatWrapping; bt.repeat.set(6, 1);
const boards = new THREE.Mesh(new THREE.BoxGeometry(80, .9, .2), new THREE.MeshStandardMaterial({ map: bt, roughness: .6 })); boards.position.set(0, .45, 5); scene.add(boards);
const stand = new THREE.Mesh(new THREE.BoxGeometry(110, 7, 10), new THREE.MeshStandardMaterial({ color: '#8a8378', roughness: .9 })); stand.position.set(0, 3.5, 14);  scene.add(stand);
const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(3.2, 13, 7), new THREE.MeshStandardMaterial({ color: '#2f4527', roughness: 1 }), 70);
{ const m = new THREE.Matrix4(); for (let i = 0; i < 70; i++) { const side = i % 2 ? 1 : -1, z = -110 + (i >> 1) * 3.4; m.makeScale(1, .8 + (i * 7 % 5) * .1, 1).setPosition(side * (52 + (i * 13 % 7)), 6, z); trees.setMatrixAt(i, m); } scene.add(trees); }
// ---- the goal: white posts and bar (12 cm), a net with depth ----
const GOAL = SIM.GOAL, postM = new THREE.MeshStandardMaterial({ color: '#f7f7f2', roughness: .35 }), goal = new THREE.Group();
const cyl = (len, x, y, z, rx, rz) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(GOAL.post, GOAL.post, len, 16), postM); m.position.set(x, y, z); m.rotation.set(rx || 0, 0, rz || 0); m.castShadow = true; goal.add(m); };
cyl(GOAL.h, -GOAL.w / 2, GOAL.h / 2, 0); cyl(GOAL.h, GOAL.w / 2, GOAL.h / 2, 0); cyl(GOAL.w + .12, 0, GOAL.h, 0, 0, Math.PI / 2);
const netC = document.createElement('canvas'); netC.width = netC.height = 64; { const g = netC.getContext('2d'); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62); }
const nt = new THREE.CanvasTexture(netC); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; const netM = (rx, ry) => { const t = nt.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .7 }); };
const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.w, GOAL.h), netM(60, 20)); back.position.set(0, GOAL.h / 2, 2); goal.add(back);
const roof = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.w, 2), netM(60, 16)); roof.rotation.x = Math.PI / 2; roof.position.set(0, GOAL.h, 1); goal.add(roof);
for (const s of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(2, GOAL.h), netM(16, 20)); side.rotation.y = Math.PI / 2; side.position.set(s * GOAL.w / 2, GOAL.h / 2, 1); goal.add(side); }
scene.add(goal);
// ---- weather, after the 00GameDevs references (our own code): wind-swept grass tufts near the ball and ground-hugging mist ----
const WIND = { t: 0 };
const grassMat = new THREE.MeshStandardMaterial({ color: '#6b9446', roughness: 1, side: THREE.DoubleSide });
grassMat.onBeforeCompile = s => { s.uniforms.uT = WIND.u = { value: 0 }; s.uniforms.uW = WIND.w = { value: new THREE.Vector2() };
  s.vertexShader = 'uniform float uT; uniform vec2 uW;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec4 wp = instanceMatrix * vec4(0.,0.,0.,1.); float h = position.y * 14.; float gust = sin(uT*1.7 + wp.x*.35 + wp.z*.21) * .5 + .5;
    transformed.x += h*h * (.012 + .03*gust) * (1. + uW.x); transformed.z += h*h * (.012*gust) * uW.y;`); };
const blade = new THREE.PlaneGeometry(.03, .11, 1, 3); blade.translate(0, .055, 0);
const NG = lite ? 4000 : 22000, grass = new THREE.InstancedMesh(blade, grassMat, NG); scene.add(grass);
function plantGrass(cx, cz) { const m = new THREE.Matrix4(), r = new THREE.Quaternion(), e = new THREE.Euler(); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < NG; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 3.5; e.set((rnd() - .5) * .5, rnd() * 3, (rnd() - .5) * .5); r.setFromEuler(e); m.compose(new THREE.Vector3(cx + (rnd() - .5) * 34, 0, cz + (rnd() - .5) * 38), r, new THREE.Vector3(1, .6 + rnd() * .8, 1)); grass.setMatrixAt(i, m); } grass.instanceMatrix.needsUpdate = true; }
const mistMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color('#e8ecee') }, uA: { value: .08 } },
  vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `uniform float uT; uniform vec3 uC; uniform float uA; varying vec2 vU; varying vec3 vP;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){ vec2 p = vP.xz*.06 + vec2(uT*.02, uT*.008); float f = n(p)*.55 + n(p*2.3 - uT*.03)*.3 + n(p*5.1)*.15;
      float edge = smoothstep(0.,.25,vU.x)*smoothstep(1.,.75,vU.x)*smoothstep(0.,.25,vU.y)*smoothstep(1.,.75,vU.y);
      gl_FragColor = vec4(uC, uA * smoothstep(.35,.8,f) * edge); }` });
for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(220, 160), mistMat); m.rotation.x = -Math.PI / 2; m.position.set(0, .25 + i * .35, -40); m.renderOrder = 2; scene.add(m); }
// ---- the ball: a size 5 with dark panels drawn on it ----
const ballC = document.createElement('canvas'); ballC.width = 512; ballC.height = 256; { const g = ballC.getContext('2d'); g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#26221e';
  for (let i = 0; i < 12; i++) { const x = (i % 6) * 85 + (i > 5 ? 42 : 0), y = i > 5 ? 180 : 76; g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.lineTo(x + 22 * Math.cos(a), y + 22 * Math.sin(a)); } g.fill(); } }
const btx = new THREE.CanvasTexture(ballC); btx.colorSpace = THREE.SRGBColorSpace;
const ball = new THREE.Mesh(new THREE.SphereGeometry(SIM.R, 32, 20), new THREE.MeshStandardMaterial({ map: btx, roughness: .5 })); ball.castShadow = true; scene.add(ball);
// ---- Scout and the other players: the family model and clip bank. One load per player (no skeleton clone in the vendored three) ----
const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder); const BASE = '../golf/assets/scout/';
const clipsP = L.loadAsync(BASE + 'scout_clips.mo.glb').catch(() => L.loadAsync(BASE + 'scout_clips.glb'));
function player(tint) { return Promise.all([L.loadAsync(BASE + 'scout_lod1.glb'), clipsP]).then(([m, c]) => { const sc = m.scene, B = {};
  sc.traverse(x => { if (x.name.startsWith('prop_')) x.visible = false; if (x.isBone) B[x.name] = x; if (x.isMesh) { x.castShadow = true; x.frustumCulled = false; if (tint && x.name === 'Scout_Body') { x.material = x.material.clone(); x.material.color.set(tint); } } });
  const root = new THREE.Group(); root.add(sc); sc.scale.setScalar(.8); scene.add(root); const mx = new THREE.AnimationMixer(sc), clips = {}; for (const a of c.animations) clips[a.name] = a;
  const P = { root, B, mx, clips, cur: null, play(name, o = {}) { const cl = clips[name]; if (!cl) return; const a = mx.clipAction(cl); if (P.cur && P.cur !== a) P.cur.fadeOut(o.fade ?? .15); a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.timeScale = o.speed || 1; a.fadeIn(o.fade ?? .15).play(); P.cur = a; } };
  return P; }); }
const CAM = { look: new THREE.Vector3(0, 0, -12) };
function resize() { const w = innerWidth, h = innerHeight; R3.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 62 : 50; cam.updateProjectionMatrix(); if (ST && ST.lv) frameCam(true); } addEventListener('resize', resize);
// ---- the players: Scout on the ball, teammates in the family orange, defenders in slate, the keeper in black ----
const ST = { mode: 'title', lv: null, lines: [], from: null, busy: false, pool: { mate: [], def: [] }, scout: null, keeper: null };
const TEAM = { mate: null, def: '#4a5866', keeper: '#202224' };
const disc = col => { const m = new THREE.Mesh(new THREE.CircleGeometry(.6, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .4, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .012; return m; };
function pool(kind, n) { const a = ST.pool[kind]; while (a.length < n) a.push(player(TEAM[kind]).then(p => (p.root.add(disc(kind === 'mate' ? '#E8622C' : '#26303a')), p))); return Promise.all(a.slice(0, n)); }
const face = (p, x, z, tx, tz) => { p.root.position.set(x, 0, z); p.root.rotation.y = Math.atan2(tx - x, tz - z); };
async function place() { const lv = ST.lv, [mates, defs] = await Promise.all([pool('mate', 4), pool('def', 5)]);
  ST.mates = mates; ST.defs = defs; const b = ST.from;
  if (ST.scout) { const holder = ST.holder; ST.scout.root.visible = true; face(ST.scout, b[0] - .35, b[1] - .55, 0, 0); ST.scout.play('ready'); }
  const ms = ST.matePos || lv.mates; mates.forEach((m, i) => { const p = ms[i]; m.root.visible = !!p; if (p) { face(m, p[0], p[1] - .4, b[0], b[1]); m.play('ready'); } });
  defs.forEach((d, i) => { const p = lv.defs[i]; d.root.visible = !!p; if (p) { face(d, p[0], p[1], b[0], b[1]); d.play('field_ready'); } });
  if (ST.keeper) { ST.keeper.root.visible = lv.keeper != null; face(ST.keeper, lv.keeper || 0, RU.KZ - .3, b[0], b[1]); ST.keeper.play('keeper_crouch'); } }
// ---- camera: high behind the ball, the goal at the top of the screen, the whole move in view ----
function frameCam(snap) { const lv = ST.lv, b = ST.from || lv.ball, pts = [b, [-3.66, 0], [3.66, 0], ...lv.mates, ...lv.defs].map(p => new THREE.Vector3(p[0], 0, p[1]));
  const c = new THREE.Vector3(); pts.forEach(p => c.add(p)); c.multiplyScalar(1 / pts.length); c.lerp(new THREE.Vector3(b[0], 0, b[1]), .25);
  // a fixed 52 degree look (68 on a phone held upright) down the pitch; move back until every key point sits inside the frame (the HUD keeps the edges)
  const ang = innerHeight > innerWidth ? 1.18 : .91, dir = new THREE.Vector3(0, Math.sin(ang), -Math.cos(ang)), probe = cam.clone(); let d = 10, pos = new THREE.Vector3();
  const put = () => { pos.copy(c).addScaledVector(dir, d); probe.position.copy(pos); probe.lookAt(c); probe.updateMatrixWorld(); };
  const centre = () => { for (let k = 0; k < 5; k++) { let lo = 1, hi = -1; for (const p of pts) { const v = p.clone().project(probe); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); } c.z += ((lo + hi) / 2) * d * .6; put(); } };
  for (; d < 90; d += 1) { put(); centre(); if (pts.every(p => { const v = p.clone().project(probe); return Math.abs(v.x) < .86 && v.y > -.8 && v.y < .8; })) break; }
  CAM.to = { pos, tgt: c }; if (snap) { cam.position.copy(pos); CAM.look.copy(c); cam.lookAt(c); } }
// ---- a level ----
const $h = (id, t) => ($(id).textContent = t);
function startLevel(lv, mode) { ST.lv = lv; ST.mode = mode; ST.lines = []; ST.from = lv.ball.slice(); ST.busy = false; ST.matePos = null; ST.defPos = null; ST.moves = null; ball.position.set(lv.ball[0], SIM.R, lv.ball[1]); clearInk(); place(); frameCam(true);
  $h('lvName', mode === 'daily' ? `Daily No. ${ST.day.no}, ${ST.dayI + 1} of 3` : lv.name); $h('touch', `Par ${lv.par} ${lv.par === 1 ? 'touch' : 'touches'}`);
  for (const c of document.querySelectorAll('.card')) c.classList.remove('on'); $('tip').textContent = lv.tip || 'Draw from the ball. Pass, bend it, score.'; $('tip').style.opacity = 1;
  const w = lv.wind; $('wind').style.display = w && (w[0] || w[1]) ? '' : 'none'; if (w) { $('wTxt').textContent = Math.round(Math.hypot(w[0], w[1]) / .447); $('wind').querySelector('svg').style.transform = `rotate(${Math.atan2(w[0], w[1]) * 180 / Math.PI}deg)`; } WIND.vec = w || [0, 0]; }
// ---- drawing: the pointer is projected onto the pitch; the line has to start at the ball ----
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v2 = new THREE.Vector2(), hit = new THREE.Vector3();
const onPitch = e => { v2.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1); ray.setFromCamera(v2, cam); return ray.ray.intersectPlane(ground, hit) ? [hit.x, hit.z] : null; };
const inkM = new THREE.MeshBasicMaterial({ color: '#f4eee6', transparent: true, opacity: .9, depthWrite: false, depthTest: false, side: THREE.DoubleSide }), ink = new THREE.Mesh(new THREE.BufferGeometry(), inkM); ink.renderOrder = 5; ink.frustumCulled = false; scene.add(ink);
const tooFar = new THREE.MeshBasicMaterial({ color: '#E8622C', transparent: true, opacity: .9, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
function drawInk(pts) { if (pts.length < 2) { ink.visible = false; return; } const pos = [], w = .12; let len = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1, nx = -dz / d * w, nz = dx / d * w; pos.push(pts[i][0] + nx, .02, pts[i][1] + nz, pts[i][0] - nx, .02, pts[i][1] - nz); if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); }
  const idx = []; for (let i = 0; i < pts.length - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); ink.geometry.dispose(); ink.geometry = g; ink.visible = true; ink.material = len > SIM.MAXLEN ? tooFar : inkM; }
// the realised ball path: a thin orange trace the ball leaves behind (what the foot actually did with the line)
const trailM = new THREE.LineBasicMaterial({ color: '#E8622C', transparent: true, opacity: .9, depthWrite: false }), trail = new THREE.Line(new THREE.BufferGeometry(), trailM); trail.renderOrder = 4; trail.frustumCulled = false; scene.add(trail);
function setTrail(path, n) { if (!path || n < 1) { trail.visible = false; return; } const a = new Float32Array((n + 1) * 3); for (let i = 0; i <= n; i++) { a[i * 3] = path[i][0]; a[i * 3 + 1] = Math.max(.03, path[i][1]); a[i * 3 + 2] = path[i][2]; }
  trail.geometry.dispose(); trail.geometry = new THREE.BufferGeometry(); trail.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); trail.visible = true; }
const clearInk = () => { ink.visible = false; trail.visible = false; };
// a soft ring at the ball: where a line starts
const ring = new THREE.Mesh(new THREE.RingGeometry(.55, .62, 48), new THREE.MeshBasicMaterial({ color: '#f4eee6', transparent: true, opacity: .55, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .015; scene.add(ring);
const D = { on: false, pts: [] }, el = R3.domElement;
el.addEventListener('pointerdown', e => { if (ST.busy || !CAM.still || !ST.lv || document.querySelector('.card.on')) return; const p = onPitch(e); if (!p || Math.hypot(p[0] - ST.from[0], p[1] - ST.from[1]) > 2.2) return;
  D.on = true; D.id = e.pointerId; D.pts = [ST.from.slice()]; D.t0 = e.timeStamp; el.setPointerCapture(e.pointerId); $('tip').style.opacity = 0; });
el.addEventListener('pointermove', e => { if (!D.on || e.pointerId !== D.id) return; const p = onPitch(e); if (!p) return; const l = D.pts[D.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > .3) { D.pts.push(p); drawInk(D.pts); } });
const up = e => { if (!D.on || e.pointerId !== D.id) return; D.on = false; try { el.releasePointerCapture(D.id); } catch (x) { /* gone */ }
  if (e.type === 'pointerup' && D.pts.length > 3) shoot({ pts: D.pts.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]), ms: Math.round(e.timeStamp - D.t0) }); else clearInk(); };
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
addEventListener('blur', () => { D.on = false; clearInk(); });   // a drag that leaves the window never sticks
// ---- a line played: the sim decides, the view plays it back at real speed ----
const WORD = { goal: 'Goal', saved: 'Saved', won: 'Tackled', wide: 'Wide', over: 'Over the bar', out: 'Out of play', stopped: 'Ran out of legs', pass: '' };
function shoot(line) { const res = RU.run(ST.lv, [...ST.lines, line], { wind: ST.lv.wind, path: true }); if (res.steps.length <= ST.lines.length) { clearInk(); return; }
  const r = res.steps[res.steps.length - 1]; ST.busy = true; ST.lines.push(line);
  // who moves: start and end of each teammate and defender over the ball's flight
  const m0 = (ST.matePos || ST.lv.mates.concat(ST.lv.run ? [ST.lv.ball] : [])).map(p => [p[0], p[1]]), d0 = (ST.defPos || ST.lv.defs).map(p => [p[0], p[1]]);
  ST.moves = { m0, m1: r.mates, d0, d1: r.defs }; show(r.strike.name, Math.round(r.strike.v * 3.6) + ' km/h', 1100); ST.anim = { r, t0: performance.now(), path: r.path }; if (ST.scout) ST.scout.play('watch_through', { once: true, fade: .06 }); }
function tick(now) { const A = ST.anim; if (!A) return; const k = (now - A.t0) / 1000, n = Math.max(0, Math.min(A.path.length - 1, Math.floor(k * 120))), p = A.path[n];
  ball.position.set(p[0], p[1], p[2]); if (n !== A.tn) { A.tn = n; setTrail(A.path, n); } const q = A.path[Math.max(0, n - 1)]; ball.rotation.x += (p[2] - q[2]) / SIM.R; ball.rotation.z -= (p[0] - q[0]) / SIM.R;
  if (ST.keeper && ST.lv.keeper != null) { const t = n / Math.max(1, A.path.length - 1); ST.keeper.root.position.x = (ST.lv.keeper || 0) + (A.r.keeperX - (ST.lv.keeper || 0)) * t; if (A.r.keeperDive && t > .6 && !A.dv) { A.dv = 1; ST.keeper.play(A.r.keeperDive > 0 ? 'dive_L' : 'dive_R', { once: true }); } }
  const M = ST.moves, tt = n / Math.max(1, A.path.length - 1); if (M) { (ST.mates || []).forEach((m, i) => { const a = M.m0[i], b = M.m1[i]; if (a && b) (m.root.visible = true), face(m, a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, p[0], p[2]); }); (ST.defs || []).forEach((d, i) => { const a = M.d0[i], b = M.d1[i]; if (a && b) face(d, a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, p[0], p[2]); }); }
  if (n < A.path.length - 1 || A.done) return; A.done = true; const r = A.r;
  if (r.kind === 'pass') { ST.from = r.at.slice(); ST.matePos = r.mates; ST.defPos = r.defs; if (ST.scout && ST.lv.run && ST.lines.length === 1) ST.scout.root.visible = false; const m = ST.mates[r.to]; if (m) m.play('stride', { once: true }); setTimeout(() => { ST.anim = null; ST.busy = false; clearInk(); frameCam(); }, 450); return; }
  const res = RU.run(ST.lv, ST.lines, { wind: ST.lv.wind }); show(WORD[r.kind], r.kind === 'goal' ? (res.precise ? 'In the corner' : '') : '', 1500);
  if (ST.scout) ST.scout.play(r.kind === 'goal' ? 'celebrate' : 'dejected', { once: true }); if (ST.keeper && r.kind === 'saved') ST.keeper.play('keeper_take', { once: true });
  setTimeout(() => { ST.anim = null; done(res); }, 1900); }
function show(t, sub, ms = 1800) { const m = $('msg'); m.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); m.classList.add('on'); clearTimeout(show.t); show.t = setTimeout(() => m.classList.remove('on'), ms); }
// ---- results, the league and the daily ----
const SAVE = 'kick.v1'; const prog = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || { stars: {}, daily: {} }; } catch (e) { return { stars: {}, daily: {} }; } };
const save = p => { try { localStorage.setItem(SAVE, JSON.stringify(p)); } catch (e) { /* private mode */ } };
const starHTML = n => [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
function done(res) { const p = prog();
  if (ST.mode === 'daily') { ST.dayLogs[ST.dayI] = ST.lines.slice(); if (ST.dayI < 2) { ST.dayI++; startLevel(ST.day.levels[ST.dayI], 'daily'); return; }
    const rec = RU.recordFrom(ST.day, ST.dayLogs); p.daily[ST.day.key] = { rec, logs: ST.dayLogs }; save(p); ST.rec = rec;
    $h('endTitle', `Daily No. ${ST.day.no}`); $('endStars').innerHTML = rec.stars.map(starHTML).join('<b></b>'); $h('endLine', `${rec.total} of 9 stars`); $('next').style.display = 'none'; $('retry').style.display = 'none'; $('share').style.display = ''; $('end').classList.add('on'); return; }
  const id = ST.lv.id; p.stars[id] = Math.max(p.stars[id] || 0, res.stars); save(p);
  $h('endTitle', res.goal ? ST.lv.name : 'Not this time'); $('endStars').innerHTML = starHTML(res.stars);
  $h('endLine', res.goal ? [`${res.touches} ${res.touches === 1 ? 'touch' : 'touches'}`, res.touches <= ST.lv.par ? 'on par' : `par ${ST.lv.par}`, res.precise ? 'weighted and placed' : ''].filter(Boolean).join(', ') : 'Draw another line.');
  const i = RU.LEVELS.indexOf(ST.lv); $('next').style.display = res.goal && i < RU.LEVELS.length - 1 ? '' : 'none'; $('retry').style.display = ''; $('share').style.display = 'none'; $('end').classList.add('on'); }
function league() { const p = prog(); $('levels').innerHTML = RU.LEVELS.map((lv, i) => { const open = i === 0 || (p.stars[RU.LEVELS[i - 1].id] || 0) > 0;
  return `<button class="lv${open ? '' : ' shut'}" data-i="${i}"><span>${i + 1}</span><em>${lv.name}</em><s>${starHTML(p.stars[lv.id] || 0)}</s></button>`; }).join('');
  for (const c of document.querySelectorAll('.card')) c.classList.remove('on'); $('league').classList.add('on'); }
$('levels').onclick = e => { const b = e.target.closest('.lv'); if (b && !b.classList.contains('shut')) startLevel(RU.LEVELS[+b.dataset.i], 'level'); };
function daily() { const key = CORE.dateKey(), p = prog(); ST.day = RU.daily(key); ST.dayI = 0; ST.dayLogs = [];
  if (p.daily[key]) { ST.rec = p.daily[key].rec; $h('endTitle', `Daily No. ${ST.day.no}`); $('endStars').innerHTML = ST.rec.stars.map(starHTML).join('<b></b>'); $h('endLine', `${ST.rec.total} of 9 stars. A new daily tomorrow.`); $('next').style.display = $('retry').style.display = 'none'; $('share').style.display = ''; for (const c of document.querySelectorAll('.card')) c.classList.remove('on'); $('end').classList.add('on'); return; }
  startLevel(ST.day.levels[0], 'daily'); }
$('pDaily').onclick = daily; $('pLeague').onclick = league; $('menu').onclick = league;
$('retry').onclick = () => startLevel(ST.lv, 'level'); $('next').onclick = () => startLevel(RU.LEVELS[RU.LEVELS.indexOf(ST.lv) + 1], 'level'); $('home').onclick = () => { for (const c of document.querySelectorAll('.card')) c.classList.remove('on'); $('title').classList.add('on'); };
$('share').onclick = async () => { const rec = ST.rec, url = location.origin + location.pathname, txt = `Scout Kick No. ${rec.no}\n${RU.strip(rec)}\n${rec.total} of 9 stars\n${url}`;
  try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); show('Copied', '', 1200); } } catch (e) { /* closed */ } };
window.__kick = { cam, CAM, ST, ink, shoot, startLevel, daily, league, RU };
// ---- boot: the title over the first level; the players load in the background ----
{ const day = RU.daily(CORE.dateKey()); $h('dayNo', `Daily No. ${Math.max(1, day.no)}`); ST.day = day; startLevel(RU.LEVELS[3], 'level'); $('title').classList.add('on'); $('tip').style.opacity = 0; }
Promise.all([player(), player(TEAM.keeper), pool('mate', 4), pool('def', 5)]).then(([s, k]) => { ST.scout = s; ST.keeper = k; place(); window.__kickReady = true; }).catch(e => { document.body.dataset.err = String(e); window.__kickReady = true; });
let last = performance.now(); R3.setAnimationLoop(now => { const dt = Math.min(.05, (now - last) / 1000); last = now; WIND.t += dt;
  if (WIND.u) { WIND.u.value = WIND.t; const w = WIND.vec || [0, 0]; WIND.w.value.set(w[0] * .15, w[1] * .15); } mistMat.uniforms.uT.value = WIND.t;
  if (CAM.to && !ST.anim) { cam.position.lerp(CAM.to.pos, .06); CAM.look.lerp(CAM.to.tgt, .06); if (cam.position.distanceTo(CAM.to.pos) < .02 && CAM.look.distanceTo(CAM.to.tgt) < .02) { cam.position.copy(CAM.to.pos); CAM.look.copy(CAM.to.tgt); } cam.lookAt(CAM.look); }
  CAM.still = !CAM.to || (cam.position.equals(CAM.to.pos) && CAM.look.equals(CAM.to.tgt));
  for (const p of [ST.scout, ST.keeper, ...(ST.mates || []), ...(ST.defs || [])]) if (p) p.mx.update(dt); tick(now); ring.visible = !ST.busy && !!ST.from; if (ST.from) { ring.position.x = ST.from[0]; ring.position.z = ST.from[1]; ring.material.opacity = .35 + .25 * Math.sin(now / 300); } R3.render(scene, cam); });
plantGrass(0, -16); resize();
