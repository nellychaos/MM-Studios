// Model contact sheet: Scout (orange) + white fielder — front-on + 3/4, stand/ready.
// Open model.html?label=before|after  (SHEET_READY when done)
import * as THREE from 'three';
import { buildScout, loadScoutAssets } from './scout.js';
import { buildFielder, applyFielderPose, POSE } from './fielders.js';
import { BODY_S } from './anim.js';

const label = new URLSearchParams(location.search).get('label') || 'model';
const CW = 300, CH = 380, cols = 4, rows = 2;
const W = cols * CW, H = rows * CH + 44;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.style.cssText = 'margin:0;background:#161616;overflow:hidden';
document.body.appendChild(renderer.domElement);
renderer.setScissorTest(true);

const scene = new THREE.Scene(); scene.background = new THREE.Color(0x6aaa52);
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x355330, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.55); sun.position.set(5, -10, 14); scene.add(sun);
scene.add(new THREE.Mesh(new THREE.CircleGeometry(10, 48), new THREE.MeshLambertMaterial({ color: 0x6aaa52 })));


async function main() {
  try { await loadScoutAssets(''); } catch (e) { console.warn('glTF load', e); }
const scout = buildScout();
// Upright facing camera (+Y toward camera after BASIS-like placement): character faces +Z in bind.
// Place Scout standing on XY ground, Z-up, facing -Y (toward typical bowler/cam).
scout.group.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2, scout.source === 'gltf' ? 0 : Math.PI, 0)); // bind Y-up -> Z-up
scout.group.position.set(0, 0, 0);
scout.bones.root.scale.setScalar(BODY_S);
// Subtle cricket-ready lean + bat grounded-ish for Scout cells with bat
for (const k of Object.keys(scout.bones)) scout.bones[k].quaternion.identity();
scout.bones.root.scale.setScalar(BODY_S);
scout.bones.spine.rotation.set(0.12, 0, 0);
scout.bones.chest.rotation.set(0.06, 0, 0);
scout.bones.upperArmL.rotation.set(-0.35, 0, 0.2);
scout.bones.upperArmR.rotation.set(-0.55, 0, -0.15);
scout.bones.lowerArmL.rotation.set(-0.4, 0, 0);
scout.bones.lowerArmR.rotation.set(-0.55, 0, 0);
scout.bones.thighL.rotation.set(-0.15, 0, 0.08);
scout.bones.thighR.rotation.set(-0.15, 0, -0.08);
scout.bones.shinL.rotation.set(0.25, 0, 0);
scout.bones.shinR.rotation.set(0.25, 0, 0);
// bat in front of body for readability
scout.bat.position.set(0.12, 0.55, 0.18);
scout.bat.rotation.set(0.15, 0.1, -0.35);
scout.bones.root.updateMatrixWorld(true);
// rest ear flop
const restL = [-0.04, -0.08, -0.22], restR = [0.08, 0.14, 0.3];
for (const s of ['L', 'R']) {
  const rest = s === 'L' ? restL : restR;
  for (let i = 0; i < 3; i++) scout.bones[`ear${s}${i}`].rotation.set(0.02 * i, 0, rest[i]);
}
scene.add(scout.group);

const fielder = buildFielder(); scene.add(fielder.group);

const cam = new THREE.PerspectiveCamera(30, CW / CH, 0.05, 80); cam.up.set(0, 0, 1);

const cells = [
  { who: 'scout', pose: 'stand', az: 0, title: 'Scout front (pads)' },
  { who: 'scout', pose: 'stand', az: 38, title: 'Scout 3/4 (pads)' },
  { who: 'scout', pose: 'shoulder', az: 55, title: 'Scout shoulders' },
  { who: 'scout', pose: 'close', az: 8, title: 'Scout face close' },
  { who: 'fielder', pose: 'stand', az: 0, title: 'Fielder front' },
  { who: 'fielder', pose: 'stand', az: 38, title: 'Fielder 3/4' },
  { who: 'fielder', pose: 'shoulder', az: 55, title: 'Fielder shoulders' },
  { who: 'fielder', pose: 'close', az: 8, title: 'Fielder face close' },
];

const banner = document.createElement('div');
banner.style.cssText = 'position:absolute;left:14px;top:10px;color:#fff;font:700 17px system-ui;text-shadow:0 1px 3px #000;z-index:2';
banner.textContent = 'Rabbit model — ' + label + '  (' + (scout.source === 'gltf' ? 'Blender glTF' : 'procedural Three.js on 33-bone rig') + ' · eyes only · Scout orange · white fielders · no headband)';
document.body.appendChild(banner);

cells.forEach((cell, i) => {
  const r = Math.floor(i / cols), c = i % cols;
  scout.group.visible = cell.who === 'scout';
  fielder.group.visible = cell.who === 'fielder';
  let hip = new THREE.Vector3(0, 0, 0.75);
  if (cell.who === 'fielder') {
    fielder.first = true;
    const pose = cell.pose === 'ready' ? POSE.ready : POSE.stand;
    applyFielderPose(fielder, pose, new THREE.Vector3(0, 0, 0), Math.PI / 2, 0.016, {
      lookAt: new THREE.Vector3(0, 14, 1.3),
    });
    fielder.bones.hips.getWorldPosition(hip);
  } else {
    scout.bones.hips.getWorldPosition(hip);
  }
  let tgt, dist, elev;
  const az = (cell.az + (+(new URLSearchParams(location.search).get('flip') || 0))) * Math.PI / 180;
  if (cell.pose === 'close') {
    tgt = new THREE.Vector3(hip.x, hip.y, hip.z + 0.52); dist = 1.45; elev = 1.32;
  } else if (cell.pose === 'shoulder') {
    tgt = new THREE.Vector3(hip.x, hip.y, hip.z + 0.28); dist = 2.05; elev = 1.45;
  } else {
    tgt = new THREE.Vector3(hip.x, hip.y, 0.9); dist = cell.who === 'scout' ? 3.6 : 4.0; elev = 1.55;
  }
  if (scout.source !== 'gltf') { tgt.z += cell.pose === 'stand' ? 0.25 : 0.32; dist *= 1.18; elev += 0.3; }
  cam.position.set(tgt.x + Math.sin(az) * dist, tgt.y - Math.cos(az) * dist, elev);
  cam.lookAt(tgt);
  const x = c * CW, y = H - 44 - (r + 1) * CH;
  renderer.setViewport(x, y, CW - 2, CH - 2);
  renderer.setScissor(x, y, CW - 2, CH - 2);
  renderer.render(scene, cam);
  const tl = document.createElement('div');
  tl.style.cssText = `position:absolute;left:${x + 8}px;top:${44 + r * CH + 6}px;color:#fff;font:600 12px system-ui;text-shadow:0 1px 2px #000`;
  tl.textContent = cell.title;
  document.body.appendChild(tl);
});
window.SHEET_READY = true;

}
main().then(() => { window.SHEET_READY = true; }).catch(e => { console.error(e); window.SHEET_READY = true; });
