// Bat close-up sheet: bats.html — the three parody bats in 3D (face, 3/4, edge, back) under venue-like sun + sky.
import * as THREE from 'three';
import { buildBat } from './scout.js';
const ids = ['hopaburra', 'greynibbles', 'mrb'], views = [['face', 0], ['3/4', 0.75], ['edge', Math.PI / 2], ['back', Math.PI]];
const W = 1600, H = 1500, cw = W / views.length, ch = H / ids.length;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); r.outputColorSpace = THREE.SRGBColorSpace; r.setScissorTest(true);
document.body.style.cssText = 'margin:0;background:#111'; document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fb4d6);
scene.add(new THREE.HemisphereLight(0xd7e6ff, 0x6b7f4a, 1.0)); const sun = new THREE.DirectionalLight(0xfff0d8, 2.3); sun.position.set(2, 3, 4); scene.add(sun);
const lab = document.createElement('div'); lab.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;font:600 14px system-ui;color:#fff;pointer-events:none`; document.body.appendChild(lab);
ids.forEach((id, row) => views.forEach(([nm, yaw], col) => {
  const bat = buildBat(1, id); bat.rotation.set(0, yaw, 0.0); bat.position.set(col * 2 + row * 20, 0.44, 0); scene.add(bat);
  const c = new THREE.PerspectiveCamera(20, cw / ch, 0.05, 50); c.position.set(col * 2 + row * 20, 0.0, 2.75); c.lookAt(col * 2 + row * 20, 0.0, 0);
  const x = col * cw, y = row * ch; r.setViewport(x, H - y - ch, cw, ch); r.setScissor(x, H - y - ch, cw, ch); r.render(scene, c);
  const d = document.createElement('div'); d.textContent = `${id} · ${nm}`; d.style.cssText = `position:absolute;left:${x + 8}px;top:${y + 8}px;background:rgba(0,0,0,.5);padding:3px 8px;border-radius:4px`; lab.appendChild(d); }));
window.SHEET_READY = true;
