// Expression / ear sheet: expr.html — Scout heads under venue-like light (warm sun, sky hemi), one cell per expression.
import * as THREE from 'three';
import { buildScout, applyFrame, setExpression, EXPR } from './scout.js';
import { BODY_S } from './anim.js';
const W = 1600, H = 520, names = ['open', 'focus', 'wince', 'celebrate', 'out'];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setScissorTest(true);
document.body.style.cssText = 'margin:0;background:#161616'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9cc3e6);
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x4f7a3a, 1.0)); const sun = new THREE.DirectionalLight(0xfff1dc, 2.2); sun.position.set(5, -6, 9); scene.add(sun);
const lab = document.createElement('div'); lab.style.cssText = `position:absolute;left:0;top:0;width:${W}px;font:600 14px system-ui;color:#fff`; document.body.appendChild(lab);
const cw = W / names.length;
names.forEach((n, i) => {
  const sc = buildScout(); sc.group.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)); sc.group.position.set(i * 3, 0, 0); scene.add(sc.group);
  for (const k in sc.bones) sc.bones[k].quaternion.identity(); sc.bones.root.scale.setScalar(BODY_S); sc.bones.root.updateMatrixWorld(true);
  setExpression(sc, n); // run the lid/ear springs to steady state
  const B = sc.bones; for (let f = 0; f < 90; f++) { B.root.updateMatrixWorld(true); applyFrameLite(sc, n); }
  const c = new THREE.PerspectiveCamera(24, cw / H, 0.05, 100); c.up.set(0, 0, 1); c.position.set(i * 3 + 0.7, -3.6, 1.6); c.lookAt(i * 3, 0, 1.38);
  renderer.setViewport(i * cw, 0, cw, H); renderer.setScissor(i * cw, 0, cw, H); renderer.render(scene, c);
  const d = document.createElement('div'); d.textContent = n; d.style.cssText = `position:absolute;left:${i * cw + 8}px;top:8px;background:rgba(0,0,0,.55);padding:3px 8px;border-radius:4px`; lab.appendChild(d);
});
function applyFrameLite(sc) { // drive only lids + ears via applyFrame with a neutral frame
  const fr = { pose: { hip: [0, 0.48, 0], hipR: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], fL: [0.09, 0, 0, 0], fR: [-0.09, 0, 0, 0] }, bat: { H: new THREE.Vector3(0.1, 0.5, 0.2), q: new THREE.Quaternion() }, earDroop: sc.expr === 'out' ? 0.8 : 0, phase: '' };
  applyFrame(sc, fr, 1 / 60, null); }
window.SHEET_READY = true;
