// Instanced spectator cards with a baked atlas (procedural “photo-like” rabbits).
// Natural fur only — never Scout orange. One InstancedMesh + atlas UVs via instanceColor unused;
// instead: atlas cells picked per-instance through a custom attribute isn't portable on MeshBasic,
// so we use N InstancedMeshes sharing one atlas material with different offset via onBeforeCompile,
// OR simpler: bake colour into atlas cells and pick random cell by using multiple materials.
// Practical approach: one atlas texture, MeshBasicMaterial, InstancedMesh with random solid tint
// multiplied onto a monochrome photo-style silhouette atlas (alphaTest).
import * as THREE from 'three';

const FUR = [0xf7f4ef, 0xf0e4d0, 0xe2d2b8, 0xd4c4a8, 0xc9a882, 0xb89878, 0xa88860, 0x8b7355, 0x6b5a48, 0x4a4038, 0xbfb3a7, 0xd8c8b0];
const CLOTH = [0x1f2a44, 0xe9e4d8, 0x7a2e2e, 0x2e4a3a, 0x2f7dd1, 0xe6457a, 0xf4d35e, 0xffffff, 0x1a1a1a, 0xc9b28a, 0x1e5c3a];

function buildAtlas() {
  const cols = 8, rows = 4, S = 64;
  const c = document.createElement('canvas'); c.width = cols * S; c.height = rows * S;
  const g = c.getContext('2d');
  let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const x = col * S, y = row * S;
    g.clearRect(x, y, S, S);
    const fur = FUR[Math.floor(rnd() * FUR.length)];
    const cloth = CLOTH[Math.floor(rnd() * CLOTH.length)];
    const hex = n => '#' + n.toString(16).padStart(6, '0');
    // soft shadow under feet
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath(); g.ellipse(x + 32, y + 58, 14, 4, 0, 0, Math.PI * 2); g.fill();
    // body
    g.fillStyle = hex(fur);
    g.beginPath(); g.ellipse(x + 32, y + 40, 13, 16, 0, 0, Math.PI * 2); g.fill();
    // clothing band
    g.fillStyle = hex(cloth);
    g.fillRect(x + 20, y + 36, 24, 10);
    // head
    g.fillStyle = hex(fur);
    g.beginPath(); g.ellipse(x + 32, y + 20, 10, 9, 0, 0, Math.PI * 2); g.fill();
    // asymmetric ears
    g.beginPath(); g.ellipse(x + 25, y + 7, 3.2, 10, -0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + 39, y + 8, 3, 9, 0.3, 0, Math.PI * 2); g.fill();
    // eye dots
    g.fillStyle = '#160D08';
    g.beginPath(); g.arc(x + 28, y + 20, 1.4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x + 36, y + 20, 1.4, 0, Math.PI * 2); g.fill();
    // clap pose (arms) on even cells
    if (col % 2 === 0) {
      g.fillStyle = hex(fur);
      g.fillRect(x + 12, y + 28, 6, 14);
      g.fillRect(x + 46, y + 28, 6, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  return { tex, cols, rows, cell: 1 / cols };
}

/**
 * Build crowd. Returns { mesh: Group, count, dispose }.
 * Uses one InstancedMesh per atlas row (shared look, different UV offset via material.map.offset)
 * — actually simpler: single material, white atlas * instanceColor doesn't tint clothing.
 * Final: one mesh, atlas as map, no vertexColors — variety is in the atlas itself; instance matrix only.
 */
export function buildCrowd(THREE_ns, opts) {
  const {
    count = 800, tiers = 3, boundaryR = 60, bowl = false,
    seed = 11, torch = false
  } = opts;
  const { tex, cols, rows } = buildAtlas();
  // Extract each cell as its own texture would be heavy. Instead: InstancedMesh with MeshBasicMaterial
  // colored by sampling — use N materials with canvas-clipped... Too heavy.
  // Practical rich look: PlaneGeometry + atlas as map, pick UV per instance with InstancedBufferAttribute
  // and a tiny onBeforeCompile. Fallback without shader: multiple InstancedMeshes (one per cell).

  const cells = cols * rows;
  const buckets = Array.from({ length: cells }, () => []);
  let s = seed >>> 0; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const placements = [];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const tier = Math.floor(rnd() * tiers);
    const r = boundaryR + 37 + tier * 10 + rnd() * 8;
    const z = tier * (bowl ? 6.2 : 5.2) + 1.35 + (r - (boundaryR + 37 + tier * 10)) * 0.5;
    const sc = 0.9 + rnd() * 0.4;
    const cell = Math.floor(rnd() * cells);
    placements.push({ a, r, z, sc, cell });
    buckets[cell].push(placements.length - 1);
  }

  const group = new THREE.Group(); group.name = 'crowd';
  const meshes = [];
  const baseGeo = new THREE.PlaneGeometry(0.95, 1.5);
  // UV for full atlas — we'll clone geo per cell and scale UV
  for (let cell = 0; cell < cells; cell++) {
    const idxs = buckets[cell];
    if (!idxs.length) continue;
    const cu = cell % cols, cv = Math.floor(cell / cols);
    const geo = baseGeo.clone();
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (cu + uv.getX(i)) / cols, 1 - (cv + (1 - uv.getY(i))) / rows);
    }
    uv.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex, alphaTest: 0.4, transparent: false, side: THREE.DoubleSide,
      depthWrite: true, fog: true
    });
    const mesh = new THREE.InstancedMesh(geo, mat, idxs.length);
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eul = new THREE.Euler();
    idxs.forEach((pi, j) => {
      const p = placements[pi];
      eul.set(Math.PI / 2, 0, p.a + Math.PI / 2);
      q.setFromEuler(eul);
      m4.compose(new THREE.Vector3(Math.cos(p.a) * p.r, Math.sin(p.a) * p.r, p.z), q, new THREE.Vector3(p.sc, p.sc, p.sc));
      mesh.setMatrixAt(j, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
    meshes.push({ mesh, geo, mat });
  }
  baseGeo.dispose();

  let torches = null;
  if (torch) {
    const tn = Math.min(400, Math.floor(count * 0.35));
    const pos = new Float32Array(tn * 3);
    let s2 = seed + 77; const rnd2 = () => { s2 = (Math.imul(s2, 1664525) + 1013904223) >>> 0; return s2 / 4294967296; };
    for (let i = 0; i < tn; i++) {
      const a = rnd2() * Math.PI * 2, tier = Math.floor(rnd2() * tiers);
      const r = boundaryR + 38 + tier * 10 + rnd2() * 8;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.sin(a) * r; pos[i * 3 + 2] = tier * 5.2 + 2.2 + rnd2() * 2;
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    torches = new THREE.Points(pg, new THREE.PointsMaterial({
      color: 0xfff4d6, size: 0.65, sizeAttenuation: true, transparent: true, opacity: 0.88, depthWrite: false
    }));
    group.add(torches);
  }

  return {
    mesh: group, count, torches,
    dispose() {
      tex.dispose();
      meshes.forEach(({ mesh, geo, mat }) => { geo.dispose(); mat.dispose(); });
      if (torches) { torches.geometry.dispose(); torches.material.dispose(); }
    }
  };
}
