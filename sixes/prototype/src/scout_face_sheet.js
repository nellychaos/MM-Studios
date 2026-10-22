// Rabbit-face variants: rows old / current / A / B / C, cols front / 3/4 / side (scout_face.html, window.SHEET_READY)
import * as THREE from 'three';
import { buildScoutProcedural } from './scout.js';
import { buildScoutMesh } from './scout_mesh.js';
import { BODY_S } from './anim.js';
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x6aaa52);
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x355330, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(6, -10, 14); scene.add(sun);
const ROWS = [['OLD primitives', buildScoutProcedural()], ['current mesh', buildScoutMesh({ face: '' })], ['A subtle', buildScoutMesh({ face: 'A' })], ['B medium', buildScoutMesh({ face: 'B' })], ['C stronger', buildScoutMesh({ face: 'C' })]];
for (const [, sc] of ROWS) { scene.add(sc.group); sc.group.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)); for (const k in sc.bones) sc.bones[k].quaternion.identity(); const b = sc.bones; b.root.scale.setScalar(BODY_S);
  b.upperArmL.rotation.set(-0.2, 0, 0.1); b.upperArmR.rotation.set(-0.2, 0, -0.1);
  for (const s of ['L', 'R']) { const r = s === 'L' ? [-0.10, -0.18, -0.45] : [0.03, 0.05, 0.12]; for (let i = 0; i < 3; i++) b[`ear${s}${i}`].rotation.set(0, 0, r[i]); } // game rest flop (applyFrame)
  if (sc.lids) for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; sc.lids['up' + s].rotation.set(-0.85, sc.source === 'mesh' ? sc.lids['up' + s].rotation.y : 0, -0.18 * k + 0.16 * k); sc.lids['lo' + s].rotation.set(1.15, sc.source === 'mesh' ? sc.lids['lo' + s].rotation.y : 0, 0.09 * k + 0.16 * k); } // 'focus' expression
  sc.bat.visible = false; b.root.updateMatrixWorld(true); }
const COLS = [['front', [0, -4.2, 1.8]], ['3/4', [2.9, -3.0, 1.8]], ['side', [4.2, 0, 1.8]], ['back 3/4 (tail)', [-2.4, 2.4, 1.0]]];
const CW = 280, CH = 300, Wd = COLS.length * CW, Hd = ROWS.length * CH;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(Wd, Hd); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setScissorTest(true);
document.body.style.cssText = 'margin:0;background:#161616'; document.body.appendChild(renderer.domElement);
const lab = document.createElement('div'); lab.style.cssText = `position:absolute;left:0;top:0;font:600 13px system-ui;color:#fff`; document.body.appendChild(lab);
const label = (x, y, t) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = `position:absolute;left:${x + 6}px;top:${y + 4}px;background:rgba(0,0,0,.55);padding:2px 6px;border-radius:4px;white-space:nowrap`; lab.appendChild(d); };
ROWS.forEach(([name, sc], ri) => COLS.forEach(([cn, p], ci) => { for (const [, o] of ROWS) o.group.visible = o === sc; const back = ci === 3;
  const cam = new THREE.PerspectiveCamera(back ? 34 : 22, CW / CH, 0.05, 100); cam.up.set(0, 0, 1); cam.position.set(...p); cam.lookAt(0, 0, back ? 0.75 : 1.72);
  const x = ci * CW, y = ri * CH; renderer.setViewport(x, Hd - y - CH, CW, CH); renderer.setScissor(x, Hd - y - CH, CW, CH); renderer.render(scene, cam); label(x, y, `${name} · ${cn}`); }));
window.SHEET_READY = true;
