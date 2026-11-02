// Venue capture + perf → HK.__CAPTURE / SHEET_READY
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import * as THREE from 'three';
import { buildStadium, readPerf } from './stadium.js';
import { FORMATS } from '../formats.js';
import { installPerfOverlay } from './perf.js';

const params = new URLSearchParams(location.search);
const only = params.get('venue');
const quality = params.get('q') || 'med';
if (params.get('nolm')) window.SCOUT_LM_OFF = true;
if (params.get('nograss')) HK.__dbgNoGrass = true;
const W = +(params.get('w') || 1400), H = +(params.get('h') || 800);

const scene = new THREE.Scene();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.style.cssText = 'margin:0;background:#111;overflow:hidden';
document.body.appendChild(renderer.domElement);
installPerfOverlay(renderer);

const world = new THREE.Group(); scene.add(world);
const C = window.SCOUT_CFG;
const ids = only ? [only] : ['subcontinent', 'english', 'aussie'];

function cam(pos, look, fov = 42) {
  const c = new THREE.PerspectiveCamera(fov, W / H, 0.1, 900);
  c.up.set(0, 0, 1); c.position.set(...pos); c.lookAt(...look); return c;
}

// Gameplay ≈ 3/4 behind batter; wide elevated overview (matches prior venue shots framing)
const VIEWS = {
  gameplay: () => cam([5.5, -18, 2.8], [0.3, 10, 1.0], 40),
  wide: () => cam([12, -42, 32], [0, 12, 4], 48),
  broadcast: () => cam([0, 34, 10.5], [0, -6, 0], 26),
  square: () => cam([22, -30, 26], [0, 0, 0], 38),
  stands: () => cam([10, 30, 4], [40, 85, 16], 55),
  standsSun: () => cam([-10, -30, 4], [-40, -85, 16], 55),
  scoreboard: () => cam([15, -5, 45], [45, 33, 38], 36)
};

(async () => {
  const out = [];
  for (const vid of ids) {
    const F = FORMATS[vid];
    await buildStadium(THREE, world, scene, renderer, C, vid, quality);
    const views = (params.get('views') || 'gameplay,wide,stands,standsSun').split(',');
    if (F.scoreStyle === 'wickets-first') views.push('scoreboard');
    for (const view of views) {
      const c = VIEWS[view]();
      renderer.info.reset();
      renderer.render(scene, c);
      renderer.render(scene, c);
      const perf = readPerf(renderer);
      out.push({
        venue: vid, city: F.city, format: F.fmtLabel, view, quality,
        drawCalls: perf.drawCalls, triangles: perf.triangles,
        textures: perf.textures, geometries: perf.geometries, lightmap: HK.__stadiumMeta && HK.__stadiumMeta.lightmap,
        dataUrl: renderer.domElement.toDataURL('image/png')
      });
    }
  }
  HK.__CAPTURE = out;
  window.SHEET_READY = true;
})().catch(err => { console.error(err); HK.__CAPTURE_ERR = String(err); window.SHEET_READY = 'error'; });
