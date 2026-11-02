// Dev-only: export each venue's static geometry to GLB for the Blender Cycles bake (tools/bake/).
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildStadium, getVenueVis } from './stadium.js';
import { getFormat } from '../formats.js';

const ids = ['subcontinent', 'english', 'aussie'];
window.SCOUT_LM_OFF = true; // export the un-baked geometry
const quals = (new URLSearchParams(location.search).get('quals') || 'low,med,high').split(',');
const scene = new THREE.Scene();
const renderer = new THREE.WebGLRenderer();
const world = new THREE.Group(); scene.add(world);
const C = window.SCOUT_CFG;
const toB64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

(async () => {
  const out = [];
  for (const vid of ids) for (const ql of quals) {
    await buildStadium(THREE, world, scene, renderer, C, vid, ql);
    world.updateMatrixWorld(true);
    const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; // Z-up -> glTF Y-up
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const counts = {}; let occ = 0; const props = {}; const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), nm = new THREE.Matrix3();
    world.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o.userData.prop) { // per-vertex ray-cast bake points (world pos + normal)
        const g = o.geometry, p = g.attributes.position, nr = g.attributes.normal, P = [];
        nm.getNormalMatrix(o.matrixWorld);
        for (let i = 0; i < p.count; i++) {
          v3.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
          n3.fromBufferAttribute(nr, i).applyMatrix3(nm).normalize();
          P.push(+v3.x.toFixed(3), +v3.y.toFixed(3), +v3.z.toFixed(3), +n3.x.toFixed(3), +n3.y.toFixed(3), +n3.z.toFixed(3));
        }
        props[o.userData.prop] = P;
      }
      if (m.transparent || o.userData.lmGround) return;
      if (o.userData.prop && o.userData.prop.startsWith('ad')) return; // thin boards/posts: receivers only
      const g = o.geometry; g.computeBoundingSphere();
      const r = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
      if (r > 300 || (!o.userData.bakeKey && r < 0.5)) return;
      const ng = new THREE.BufferGeometry();
      const src = g.index ? g.toNonIndexed() : g;
      ng.setAttribute('position', src.attributes.position.clone());
      ng.applyMatrix4(o.matrixWorld); ng.computeVertexNormals();
      const mesh = new THREE.Mesh(ng, white);
      mesh.name = o.userData.bakeKey ? 'bake_' + o.userData.bakeKey : 'occ_' + (occ++);
      if (o.userData.bakeKey) counts[o.userData.bakeKey] = g.attributes.position.count;
      root.add(mesh);
    });
    const glb = await new GLTFExporter().parseAsync(root, { binary: true });
    const V = getVenueVis(vid), F = getFormat(vid);
    const sunI = F.format === 'T20' ? 1.55 : V.sun.intensity, hemiI = F.format === 'T20' ? 1.0 : V.sun.hemi;
    const meta = { venue: vid, R: C.boundaryR, groundExtent: C.boundaryR + 34, sunPos: V.sun.pos, sunI, hemiI, overcast: !!V.overcast, counts, quality: ql, props };
    out.push({ venue: vid + '_' + ql, key: 'static', ext: 'glb', dataUrl: 'data:model/gltf-binary;base64,' + toB64(glb) });
    out.push({ venue: vid + '_' + ql, key: 'meta', ext: 'json', dataUrl: 'data:application/json;base64,' + btoa(JSON.stringify(meta)) });
  }
  HK.__EXPORT = out; window.SHEET_READY = true;
})().catch(e => { console.error(e.stack || e); HK.__EXPORT = []; window.SHEET_READY = 'error'; });
