// v25 sculpt Scout sheets: scout_sculpt.html?sheet=turntable|compare  (window.SHEET_READY)
import * as THREE from 'three';
import { applyFrame } from './scout.js';
import { buildScoutMesh, sculptReady } from './scout_mesh.js';
import { buildScoutMesh as buildV22 } from './scout_mesh_v22.js';
import { idlePre, idlePost } from './scout_idle.js';
import { setKitBrand } from './scout_kit.js';
import { computeFrame, contactPoint, BODY_S } from './anim.js';
import { placeScout } from './place.js';
const C = window.SCOUT_CFG, Sim = window.ScoutSim, Q = new URLSearchParams(location.search), sheet = Q.get('sheet') || 'turntable', low = Q.get('scoutq') === 'low';
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x6f9e5a);
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3d5a35, 1.15)); const sun = new THREE.DirectionalLight(0xfff3e2, 1.6); sun.position.set(6, -10, 14); scene.add(sun);
const back = new THREE.DirectionalLight(0xffe2c4, 0.55); back.position.set(-3, 9, 6); scene.add(back); // late-afternoon back light (shows light through the ears)
const grass = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x6f9e5a })); scene.add(grass);
const hero = buildScoutMesh({ quality: low ? 'low' : '' }), v22 = buildV22({ face: 'C' }); scene.add(hero.group, v22.group); setKitBrand(hero, Q.get('bat') || 'hopaburra');
function stand(sc) { sc.group.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)); sc.group.position.set(0, 0, 0); for (const k in sc.bones) sc.bones[k].quaternion.identity(); const b = sc.bones; b.root.scale.setScalar(BODY_S);
  b.spine.rotation.set(0.08, 0, 0); b.upperArmL.rotation.set(-0.12, 0, sc.sculpt ? 0.42 : 0.12); b.upperArmR.rotation.set(-0.15, 0, sc.sculpt ? -0.42 : -0.1); // v25: the official neutral holds the arms out (A) b.lowerArmL.rotation.set(-0.35, 0, 0); b.lowerArmR.rotation.set(-0.45, 0, 0);
  b.thighL.rotation.set(-0.1, 0, 0.06); b.thighR.rotation.set(-0.1, 0, -0.06); b.shinL.rotation.set(0.15, 0, 0); b.shinR.rotation.set(0.15, 0, 0);
  for (const s of ['L', 'R']) { const r = s === 'L' ? [-0.10, -0.18, -0.45] : [0.03, 0.05, 0.12]; for (let i = 0; i < 3; i++) b[`ear${s}${i}`].rotation.set(0, 0, r[i]); }
  if (sc.lids) for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; sc.lids['up' + s].rotation.x = -0.85; sc.lids['lo' + s].rotation.x = 1.15; sc.lids['up' + s].rotation.z = -0.18 * k + 0.16 * k; }
  sc.bat.position.set(0.12, 0.55, 0.18); sc.bat.rotation.set(0.15, 0.1, -0.35); b.root.updateMatrixWorld(true); }
const SH = [-1, -0.95, -0.3, 0.9, 1.15], [hx, ax0, ay0, sp, bz] = SH, L = Math.hypot(ax0, ay0), ax = ax0 / L, ay = ay0 / L, kit = Sim.batKit(C), dur = Sim.swingDur(C, sp, kit);
const geom = Sim.contactGeom(C, hx, 0, { ax, ay, speed: sp, loft: 0, gram: null }, kit, { x: C.batX, z: bz, vx: 0, vy: 30 }, 0), cp = contactPoint(C, Sim.planeDist(C, hx), hx, 0, ax, ay, bz, geom);
const sw = { t: 1, dur, ax, ay, speed: sp, loft: 0, gram: null, plane: geom.plane };
const F = (t, swing, react) => computeFrame({ C, t, tB: 0.5, hx: swing ? hx : 0, hz: 0, shift: 0, cross: { t: 1 + dur, z: bz }, ballZ: bz, swing: swing ? sw : null, contactSim: cp.sim, contactD: cp.d, face: geom.face, react: react || null });
const bowlerW = new THREE.Vector3(0, -20, 1.2);
function game(sc, t, swing, react, S) { const fr = F(t, swing, react); placeScout(sc, C, 0, fr.root); sc.first = true; sc._idle = null;
  for (let i = 0; i < 30; i++) { if (sc.hero && S) idlePre(sc, fr, S, C); applyFrame(sc, fr, 1 / 60, bowlerW); if (sc.hero && S) idlePost(sc, fr, S, C, 1 / 60); } }
const ctr = sc => { const v = new THREE.Vector3(); sc.bones.hips.getWorldPosition(v); return v; };
const head = sc => { const v = new THREE.Vector3(); sc.bones.head.getWorldPosition(v); return v; };
const FLIGHT = { phase: 'flight', tick: 0 };
const CELLS = {
  front: [sc => stand(sc), c => [[c.x, c.y - 7.0, 1.25], [c.x, c.y, 1.15], 27]],
  '3/4': [sc => stand(sc), c => [[c.x + 5, c.y - 5, 1.35], [c.x, c.y, 1.15], 27]],
  side: [sc => stand(sc), c => [[c.x + 7.0, c.y, 1.25], [c.x, c.y, 1.15], 27]],
  back: [sc => stand(sc), c => [[c.x - 4, c.y + 5.8, 1.45], [c.x, c.y, 1.15], 27]],
  'face close-up': [sc => stand(sc), (c, sc) => { const h = head(sc); return [[h.x + 0.5, h.y - 2.3, h.z + 0.4], [h.x, h.y, h.z + 0.24], 18]; }],
  'stance (squint)': [sc => game(sc, 0.4, false, null, FLIGHT), c => [[c.x + 0.6, c.y - 6.4, 1.3], [c.x, c.y, 1.1], 28]],
  'mid-swing (pull)': [sc => game(sc, 1 + dur * 0.55, true, null, FLIGHT), c => [[c.x + 0.6, c.y - 6.4, 1.3], [c.x, c.y, 1.1], 30]],
  'celebration (six)': [sc => game(sc, 3, true, { type: 'six', t: 1.0 }, { phase: 'done', tick: 0 }), c => [[c.x + 1.5, c.y - 6.4, 1.45], [c.x, c.y, 1.25], 32]],
};
let rows, cols; if (sheet === 'compare') { rows = [['v22', v22], ['v25 sculpt', hero]]; cols = ['front', '3/4', 'face close-up', 'stance (squint)', 'mid-swing (pull)', 'celebration (six)']; }
else { rows = [['v25 sculpt' + (low ? ' · LOW' : ''), hero]]; cols = Object.keys(CELLS); }
const CW = sheet === 'compare' ? 300 : 340, CH = sheet === 'compare' ? 400 : 460, perRow = sheet === 'compare' ? cols.length : 4, gridR = sheet === 'compare' ? rows.length : 2;
const Wd = perRow * CW, Hd = gridR * CH;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(Wd, Hd); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setScissorTest(true); renderer.info.autoReset = false;
document.body.style.cssText = 'margin:0;background:#161616'; document.body.appendChild(renderer.domElement);
const lab = document.createElement('div'); lab.style.cssText = 'position:absolute;left:0;top:0;font:600 13px system-ui;color:#fff'; document.body.appendChild(lab);
const label = (x, y, t) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = `position:absolute;left:${x + 6}px;top:${y + 4}px;background:rgba(0,0,0,.55);padding:2px 6px;border-radius:4px;white-space:nowrap`; lab.appendChild(d); };
const stats = [];
sculptReady().then(() => { rows.forEach(([rn, sc], ri) => cols.forEach((cn, ci) => { for (const [, o] of rows) o.group.visible = o === sc; hero.group.visible = sc === hero; v22.group.visible = sc === v22; grass.visible = cn !== 'face close-up';
  const [pose, camF] = CELLS[cn]; pose(sc); sc.group.updateMatrixWorld(true); const [p, l, fov] = camF(ctr(sc), sc);
  const cam = new THREE.PerspectiveCamera(fov, CW / CH, 0.05, 200); cam.up.set(0, 0, 1); cam.position.set(...p); cam.lookAt(...l);
  const idx = sheet === 'compare' ? ri * cols.length + ci : ci, x = (idx % perRow) * CW, y = Math.floor(idx / perRow) * CH;
  renderer.info.reset(); renderer.setViewport(x, Hd - y - CH, CW, CH); renderer.setScissor(x, Hd - y - CH, CW, CH); renderer.render(scene, cam); stats.push([rn, cn, renderer.info.render.calls, renderer.info.render.triangles]); label(x, y, `${rn} · ${cn}`); }));
window.SHEET_STATS = stats; window.SHEET_READY = true; });
