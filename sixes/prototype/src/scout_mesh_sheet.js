// Old (separate primitives) vs new (single skinned mesh) Scout comparison: scout_mesh.html  (window.SHEET_READY)
import * as THREE from 'three';
import { buildScoutProcedural, applyFrame } from './scout.js';
import { buildScoutMesh } from './scout_mesh.js';
import { computeFrame, contactPoint, BODY_S } from './anim.js';
import { placeScout } from './place.js';
const C = window.SCOUT_CFG, Sim = window.ScoutSim, Q = new URLSearchParams(location.search), only = Q.get('cols');
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x6aaa52);
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x355330, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(6, -10, 14); scene.add(sun);
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x6aaa52 })));
const old = buildScoutProcedural(), neo = buildScoutMesh(); scene.add(old.group, neo.group);
function stand(sc) { sc.group.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)); sc.group.position.set(0, 0, 0); for (const k in sc.bones) sc.bones[k].quaternion.identity(); const b = sc.bones; b.root.scale.setScalar(BODY_S);
  b.spine.rotation.set(0.12, 0, 0); b.upperArmL.rotation.set(-0.35, 0, 0.2); b.upperArmR.rotation.set(-0.55, 0, -0.15); b.lowerArmL.rotation.set(-0.4, 0, 0); b.lowerArmR.rotation.set(-0.55, 0, 0);
  b.thighL.rotation.set(-0.15, 0, 0.08); b.thighR.rotation.set(-0.15, 0, -0.08); b.shinL.rotation.set(0.25, 0, 0); b.shinR.rotation.set(0.25, 0, 0);
  for (const s of ['L', 'R']) { const r = s === 'L' ? [-0.04, -0.08, -0.22] : [0.08, 0.14, 0.3]; for (let i = 0; i < 3; i++) b[`ear${s}${i}`].rotation.set(0.02 * i, 0, r[i]); }
  sc.bat.position.set(0.12, 0.55, 0.18); sc.bat.rotation.set(0.15, 0.1, -0.35); if (sc.lids) for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; sc.lids['up' + s].rotation.set(-1.25, sc === neo ? 0.34 * k : 0, 0.16 * k); sc.lids['lo' + s].rotation.set(1.3, sc === neo ? 0.34 * k : 0, 0.16 * k); } b.root.updateMatrixWorld(true); }
// game frames: a real pull (same numbers as anim.test.js)
const shot = (Q.get('shot') || 'pull'), SH = { pull: [-1, -0.95, -0.3, 0.9, 1.15], cover: [1, 0.6, -0.8, 0.85, 0.5], cut: [-1, 1, 0.1, 0.85, 0.95] }[shot];
const [hx, ax0, ay0, sp, bz] = SH, L = Math.hypot(ax0, ay0), ax = ax0 / L, ay = ay0 / L, kit = Sim.batKit(C), dur = Sim.swingDur(C, sp, kit);
const GR = shot === 'cut' ? 'cut' : null, geom = Sim.contactGeom(C, hx, 0, { ax, ay, speed: sp, loft: 0, gram: GR }, kit, { x: C.batX, z: bz, vx: 0, vy: 30 }, 0), cp = contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz, geom);
const sw = { t: 1, dur, ax, ay, speed: sp, loft: 0, gram: GR, plane: geom.plane };
const F = (t, swing) => computeFrame({ C, t, tB: 0.5, hx: swing ? hx : 0, hz: 0, shift: 0, cross: { t: 1 + dur, z: bz }, ballZ: bz, swing: swing ? sw : null, contactSim: cp.sim, contactD: cp.d, face: geom.face, react: null });
const bowlerW = new THREE.Vector3(0, -20, 1.2);
function game(sc, t, swing) { const fr = F(t, swing); placeScout(sc, C, 0, fr.root); sc.first = true; for (let i = 0; i < 30; i++) applyFrame(sc, fr, 1 / 60, bowlerW); }
const ctr = sc => { const v = new THREE.Vector3(); sc.bones.hips.getWorldPosition(v); return v; };
const COLS = [
  ['front', sc => stand(sc), c => [[c.x, c.y - 5.6, 1.0], [c.x, c.y, 0.92], 26]],
  ['side', sc => stand(sc), c => [[c.x + 5.6, c.y, 1.0], [c.x, c.y, 0.92], 26]],
  ['face', sc => stand(sc), c => [[c.x + 0.3, c.y - 2.2, 1.6], [c.x, c.y, 1.5], 24]],
  ['stance', sc => game(sc, 0.4, false), c => [[c.x + 0.6, c.y - 5.4, 1.1], [c.x, c.y, 0.9], 28]],
  [shot + ' mid-swing', sc => game(sc, 1 + dur * 0.55, true), c => [[c.x + 0.6, c.y - 5.4, 1.1], [c.x, c.y, 0.9], 30]],
  [shot + ' contact (side)', sc => game(sc, 1 + dur, true), c => [[c.x + 5.4, c.y + 0.6, 1.1], [c.x, c.y, 0.9], 30]],
].filter((_, i) => !only || only.split(',').includes(String(i)));
const CW = 300, CH = 400, Wd = COLS.length * CW, Hd = 2 * CH;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(Wd, Hd); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setScissorTest(true);
document.body.style.cssText = 'margin:0;background:#161616'; document.body.appendChild(renderer.domElement);
const lab = document.createElement('div'); lab.style.cssText = `position:absolute;left:0;top:0;width:${Wd}px;height:${Hd}px;pointer-events:none;font:600 13px system-ui;color:#fff`; document.body.appendChild(lab);
const label = (x, y, t) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = `position:absolute;left:${x + 6}px;top:${y + 4}px;background:rgba(0,0,0,.55);padding:2px 6px;border-radius:4px`; lab.appendChild(d); };
COLS.forEach(([name, pose, camF], ci) => [old, neo].forEach((sc, ri) => { old.group.visible = sc === old; neo.group.visible = sc === neo; pose(sc); const c = ctr(sc), [p, l, fov] = camF(c);
  const cam = new THREE.PerspectiveCamera(fov, CW / CH, 0.05, 200); cam.up.set(0, 0, 1); cam.position.set(...p); cam.lookAt(...l);
  const x = ci * CW, y = ri * CH; renderer.setViewport(x, Hd - y - CH, CW, CH); renderer.setScissor(x, Hd - y - CH, CW, CH); renderer.render(scene, cam); label(x, y, (ri ? 'NEW single mesh · ' : 'OLD primitives · ') + name); }));
const info = renderer.info.render; window.SHEET_READY = true; document.title = 'READY';
