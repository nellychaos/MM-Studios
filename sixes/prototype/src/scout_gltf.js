// Load Blender-authored Scout / fielder glTFs and adapt them to the applyFrame / fielders API.
// Bone names match art/blender/BONE_MAP.md and the former procedural BONES table.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BODY_S } from './anim.js';

const ORANGE = 0xff5607, OUTLINE = 0x5a1d00;
const FUR_F = 0xf3efe6, INNER_F = 0xf4dcd6, F_OUTLINE = 0x3e4656;

function toonGradient() {
  const d = new Uint8Array([70, 160, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
function outlineMaterial(color, thick) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>',
      `vec3 transformed = vec3(position) + normal * ${thick.toFixed(4)};`);
  };
  return m;
}

let scoutTpl = null, fielderTpl = null, ready = null;

function collectBones(root) {
  const bones = {};
  root.traverse(o => { if (o.isBone) bones[o.name] = o; });
  return bones;
}

function toonizeMaterials(root, kind) {
  const grad = toonGradient();
  const fur = kind === 'fielder'
    ? new THREE.MeshToonMaterial({ color: FUR_F, gradientMap: grad })
    : new THREE.MeshToonMaterial({ color: ORANGE, gradientMap: grad });
  const accent = kind === 'fielder'
    ? new THREE.MeshToonMaterial({ color: INNER_F, gradientMap: grad })
    : fur;
  const eye = new THREE.MeshBasicMaterial({ color: 0x1a1a1a });
  const pad = new THREE.MeshToonMaterial({ color: 0xf3efe8, gradientMap: grad });
  const glove = new THREE.MeshToonMaterial({ color: 0xf7f4ef, gradientMap: grad });
  const wood = new THREE.MeshToonMaterial({ color: 0xe8d3a0, gradientMap: grad });
  root.traverse(o => {
    if (!o.isMesh) return;
    const n = (o.name || '') + '|' + (o.material && o.material.name || '');
    if (/eye|Eyes/i.test(n)) o.material = eye;
    else if (/pad/i.test(n)) o.material = pad;
    else if (/glove/i.test(n)) o.material = glove;
    else if (/bat|Wood|Handle/i.test(n)) o.material = wood;
    else if (/Inner|Cream/i.test(n)) o.material = accent;
    else o.material = fur;
    o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
  });
}

function addOutline(skinnedMeshes, color, thick) {
  const outs = [];
  for (const mesh of skinnedMeshes) {
    const ol = new THREE.SkinnedMesh(mesh.geometry, outlineMaterial(color, thick));
    ol.bind(mesh.skeleton, mesh.bindMatrix);
    ol.frustumCulled = false;
    mesh.parent.add(ol);
    outs.push(ol);
  }
  return outs;
}

function makeProceduralBat(group) {
  const grad = toonGradient();
  const bat = new THREE.Group(); bat.name = 'bat';
  const wood = new THREE.MeshToonMaterial({ color: 0xe8d3a0, gradientMap: grad });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.56, 0.045), wood); blade.position.y = -0.47;
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.03), wood); spine.position.set(0, -0.46, -0.03);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.32, 8), new THREE.MeshToonMaterial({ color: 0x2a2a2a, gradientMap: grad })); handle.position.y = -0.03;
  const bo = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.56, 0.045), outlineMaterial(0x3a2a10, 0.008)); bo.position.y = -0.47;
  bat.add(blade, spine, handle, bo); group.add(bat); return bat;
}

function adaptClone(root, kind, opts = {}) {
  // SkeletonUtils.clone preserves skinning + bone hierarchy
  const group = new THREE.Group();
  group.add(root);
  toonizeMaterials(root, kind);

  const bones = collectBones(root);
  const skinned = [];
  root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  const outline = addOutline(skinned, kind === 'fielder' ? F_OUTLINE : OUTLINE, kind === 'fielder' ? 0.009 : 0.008);

  // Remove exported bat for fielders / when we use procedural bat for contact fidelity
  let bat = null;
  const kit = [];
  root.traverse(o => {
    if (/^bat$/i.test(o.name) && o.isMesh) { o.visible = false; }
    if (/^pad|^glove/i.test(o.name)) kit.push(o);
  });
  if (kind === 'fielder' || opts.kit === false) {
    for (const o of kit) o.visible = false;
  }
  // Always use procedural bat for Scout so applyFrame grip/contact tests stay exact
  if (kind === 'scout' && opts.kit !== false) bat = makeProceduralBat(group);
  else bat = new THREE.Group(); // empty placeholder so applyFrame can set pos/quat harmlessly if called

  if (bones.root) { bones.root.scale.setScalar(BODY_S); bones.root.updateMatrixWorld(true); }

  const ears = { L: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })), R: [0, 1, 2].map(() => ({ ox: 0, oz: 0, vx: 0, vz: 0 })) };
  const prevHead = new THREE.Vector3(), prevVel = new THREE.Vector3();
  let first = true;
  return {
    group, mesh: skinned[0] || null, bones, bat, kit, ears, prevHead, prevVel, outline,
    source: 'gltf', kind,
    get first() { return first; }, set first(v) { first = v; },
  };
}

function urlFor(kind) {
  // Relative to prototype/index.html
  return kind === 'fielder' ? 'assets/models/fielder.glb' : 'assets/models/scout.glb';
}

/** Parse ArrayBuffer (browser fetch or node fs). */
export function parseScoutGltf(buffer, kind = 'scout') {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.parse(buffer, '', gltf => resolve(gltf), reject);
  }).then(gltf => {
    if (kind === 'fielder') fielderTpl = gltf; else scoutTpl = gltf;
    return gltf;
  });
}

export async function loadScoutAssets(base = '') {
  if (ready) return ready;
  ready = (async () => {
    if (!/[?&]model=gltf\b/.test((typeof location !== 'undefined' && location.search) || '')) throw new Error('procedural default (add ?model=gltf for Blender glb)');
    const loader = new GLTFLoader();
    const load = (u) => new Promise((res, rej) => loader.load(base + u, res, undefined, rej));
    scoutTpl = await load(urlFor('scout'));
    fielderTpl = await load(urlFor('fielder'));
    return { scoutTpl, fielderTpl };
  })();
  return ready;
}

export function scoutAssetsReady() { return !!(scoutTpl && fielderTpl); }

/** Build from loaded glTF. Falls back to null if assets not loaded (caller uses procedural). */
export function buildScoutFromGltf(opts = {}) {
  const kind = (opts.kit === false || opts.creamAccents) ? 'fielder' : 'scout';
  // Scout batsman: scout.glb. White rabbits (fielders / non-striker): fielder.glb. No headbands on either.
  const tpl = kind === 'fielder' ? fielderTpl : scoutTpl;
  if (!tpl) return null;
  const root = cloneSkinned(tpl.scene);
  return adaptClone(root, kind === 'fielder' ? 'fielder' : 'scout', opts);
}
