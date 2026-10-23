// Authored (scripted) stadium architecture — tiered seating, roofs, towers, pavilion, scoreboard.
// Geometries are merged per-material to stay within the draw-call budget. Vertex AO stands in for
// Blender lightmaps when Cycles bake isn't available on the box.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function paintAO(geo, fn) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const ao = fn(pos.getX(i), pos.getY(i), pos.getZ(i), i);
    col[i * 3] = ao; col[i * 3 + 1] = ao; col[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function stepGeo(w, d, h) {
  // Box centred; local +Z is up after we orient
  return new THREE.BoxGeometry(w, d, h);
}

/**
 * Build one venue's stands into `world`.
 * @returns {{ parts: number }}
 */
export function buildAuthoredStands(world, opts) {
  const {
    R, tiers = 3, bowl = false, segs = 40,
    roof = false, cantilever = false, pavilion = false,
    scoreboard = false, floodlights = false,
    Q, standMat, seatMat, roofMat, brickMat, metalMat, creamMat, facadeMat,
    boardTex = null, hill = false, grassMat = null
  } = opts;

  const wallGeos = [], seatGeos = [], roofGeos = [], metalGeos = [], brickGeos = [], creamGeos = [], facadeGeos = [];
  const tierH = bowl ? 6.2 : 5.2;
  const stepsPerTier = bowl ? 5 : 4;
  const stepH = 0.85, stepD = 1.55;

  // ---- Tiered seating: stepped rings (authored rows, not a single cylinder) ----
  for (let t = 0; t < tiers; t++) {
    const baseR = R + 36 + t * 10;
    const baseZ = t * tierH;
    // Back wall behind this tier
    {
      const wall = new THREE.CylinderGeometry(baseR + 9.2, baseR + 9.2, tierH * 0.95, segs, 1, true);
      wall.rotateX(Math.PI / 2);
      wall.translate(0, 0, baseZ + tierH * 0.45);
      paintAO(wall, (x, y, z) => 0.55 + 0.45 * Math.max(0, Math.min(1, (z - baseZ) / tierH)));
      wallGeos.push(wall);
    }
    // Stepped seats
    for (let s = 0; s < stepsPerTier; s++) {
      const r0 = baseR + 0.8 + s * stepD;
      const r1 = r0 + stepD * 0.92;
      const z = baseZ + 0.4 + s * stepH;
      const ring = new THREE.RingGeometry(r0, r1, segs);
      ring.translate(0, 0, z);
      paintAO(ring, () => 0.72 + 0.2 * (s / stepsPerTier));
      seatGeos.push(ring);
      // Riser (front face of step)
      const riser = new THREE.CylinderGeometry(r0, r0, stepH * 0.9, segs, 1, true);
      riser.rotateX(Math.PI / 2);
      riser.translate(0, 0, z - stepH * 0.4);
      paintAO(riser, () => 0.5);
      wallGeos.push(riser);
    }
    // Vomitory gaps: darker aisle strips every 45°
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const aisle = new THREE.BoxGeometry(1.2, 8.5, 0.08);
      aisle.rotateZ(ang);
      aisle.translate(Math.cos(ang) * (baseR + 4.5), Math.sin(ang) * (baseR + 4.5), baseZ + 0.35);
      paintAO(aisle, () => 0.4);
      wallGeos.push(aisle);
    }
  }

  // ---- Roofs / cantilevers ----
  if (roof || cantilever) {
    const start = Math.max(0, tiers - (cantilever ? 1 : 2));
    for (let t = start; t < tiers; t++) {
      const baseR = R + 36 + t * 10;
      const z = t * tierH + (cantilever ? 7.5 : 6.2);
      // Outer canopy ring
      const canopy = new THREE.CylinderGeometry(baseR + 11, baseR + 1.5, cantilever ? 0.6 : 1.0, segs, 1, true);
      canopy.rotateX(Math.PI / 2);
      canopy.translate(0, 0, z);
      paintAO(canopy, () => 0.85);
      roofGeos.push(canopy);
      // Cantilever fascia
      if (cantilever) {
        const lip = new THREE.TorusGeometry(baseR + 5.5, 0.22, 4, segs);
        lip.translate(0, 0, z - 0.35);
        roofGeos.push(lip);
      }
      // Support columns every 30°
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2 + 0.1;
        const col = new THREE.CylinderGeometry(0.35, 0.45, z - 0.5, 6);
        col.rotateX(Math.PI / 2);
        col.translate(Math.cos(ang) * (baseR + 2), Math.sin(ang) * (baseR + 2), z / 2);
        paintAO(col, (x, y, zz) => 0.45 + 0.4 * (zz / z));
        metalGeos.push(col);
      }
    }
  }

  // ---- Floodlight / lattice towers ----
  if (floodlights) {
    for (let i = 0; i < 4; i++) {
      const ang = i * Math.PI / 2 + Math.PI / 4;
      const r = R + 50;
      const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
      const H = 32;
      const pole = new THREE.CylinderGeometry(0.4, 0.55, H, 8);
      pole.rotateX(Math.PI / 2);
      pole.translate(x, y, H / 2);
      metalGeos.push(pole);
      // Lattice cross braces
      for (let k = 1; k <= 5; k++) {
        const brace = new THREE.BoxGeometry(2.4, 0.1, 0.1);
        brace.rotateZ(ang + Math.PI / 2);
        brace.translate(x, y, k * (H / 6));
        metalGeos.push(brace);
      }
      // Head bank
      const head = new THREE.BoxGeometry(7.5, 3.4, 1.5);
      // orient roughly toward pitch — bake rotation into matrix via translate after rotate
      head.rotateZ(ang);
      head.translate(x, y, H + 0.8);
      metalGeos.push(head);
    }
  }

  // ---- Pavilion (London) ----
  if (pavilion) {
    const yPav = R + 44;
    const body = new THREE.BoxGeometry(36, 14, 16);
    body.translate(0, yPav, 8);
    paintAO(body, (x, y, z) => 0.6 + 0.35 * (z / 16));
    brickGeos.push(body);
    // Pitched roof slabs
    const roofL = new THREE.BoxGeometry(38, 15, 0.7);
    roofL.rotateX(0.38); roofL.translate(0, yPav - 1, 18.2);
    roofGeos.push(roofL);
    const roofR = new THREE.BoxGeometry(38, 15, 0.7);
    roofR.rotateX(-0.38); roofR.translate(0, yPav + 1, 18.2);
    roofGeos.push(roofR);
    // Clock tower
    const tower = new THREE.BoxGeometry(5, 5, 10);
    tower.translate(0, yPav, 23);
    brickGeos.push(tower);
    const clock = new THREE.CircleGeometry(1.5, 24);
    clock.rotateX(Math.PI / 2);
    clock.translate(0, yPav - 7.1, 24);
    creamGeos.push(clock);
    // Balcony rail + wood band
    const rail = new THREE.BoxGeometry(32, 0.35, 1.3);
    rail.translate(0, yPav - 7.1, 11);
    creamGeos.push(rail);
    // Windows as recessed dark cream panels
    for (let k = 0; k < 9; k++) {
      const win = new THREE.PlaneGeometry(1.8, 2.6);
      win.rotateX(Math.PI / 2);
      win.translate(-14 + k * 3.5, yPav - 7.15, 12.2);
      creamGeos.push(win);
    }
    // Marquees
    for (const [mx, my] of [[18, yPav - 5], [-22, yPav - 4], [30, yPav - 7], [-30, yPav - 6]]) {
      const tent = new THREE.ConeGeometry(3.2, 2.5, 4);
      tent.rotateX(Math.PI / 2); tent.rotateZ(Math.PI / 4);
      tent.translate(mx, my, 3.1);
      creamGeos.push(tent);
    }
  }

  // ---- Scoreboard structure (Melbourne) ----
  if (scoreboard) {
    const g = new THREE.Group();
    const back = new THREE.BoxGeometry(32, 1.2, 18);
    // We'll add as meshes directly for the board (needs unique map) rather than merge
    const backMesh = new THREE.Mesh(back, facadeMat || metalMat);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(29, 14.5),
      new THREE.MeshBasicMaterial({ map: boardTex || undefined, color: boardTex ? 0xffffff : 0x1a1c1f })
    );
    board.position.z = 0.7;
    const bezelMat = new THREE.MeshBasicMaterial({ color: 0x0a0c10 });
    const posts = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 22), metalMat);
    posts.position.z = -8;
    backMesh.userData.prop = 'sb_back'; posts.userData.prop = 'sb_posts';
    g.add(backMesh, board, posts);
    // Side legs
    for (const sx of [-14, 14]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 28), metalMat);
      leg.position.set(sx, 0, -5); leg.userData.prop = 'sb_leg' + sx; g.add(leg);
    }
    g.position.set(R * 0.72, R * 0.5, 36);
    g.up.set(0, 0, 1);
    g.lookAt(0, 0, 6);
    world.add(g);
  }

  // ---- Hill bank (Melbourne) ----
  if (hill && grassMat) {
    const hillGeo = new THREE.CylinderGeometry(34, 46, 11, 28, 1, true, -0.15, Math.PI * 0.5);
    hillGeo.rotateX(Math.PI / 2);
    hillGeo.rotateZ(0.55);
    hillGeo.translate(R * 0.68, R * 0.4, 4);
    const hillMesh = new THREE.Mesh(hillGeo, grassMat); hillMesh.userData.prop = 'hill';
    hillMesh.receiveShadow = !!(Q && Q.shadows);
    world.add(hillMesh);
  }

  // ---- Merge & add ----
  const addMerged = (geos, mat, shadow = true, key = '') => {
    if (!geos.length || !mat) return 0;
    // Ensure all have color attr for vertexColors materials
    geos.forEach(g => {
      if (!g.attributes.color) paintAO(g, () => 0.85);
    });
    let merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    if (!merged) return 0;
    // Non-indexed so Cycles lightmap UV seams map 1:1 onto triangles (src/venues/lightmaps.js)
    if (merged.index) { const ni = merged.toNonIndexed(); merged.dispose(); merged = ni; }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'bake_' + key; mesh.userData.bakeKey = key;
    mesh.receiveShadow = !!(Q && Q.shadows && shadow);
    mesh.castShadow = !!(Q && Q.shadows && shadow);
    world.add(mesh);
    return 1;
  };

  let draws = 0;
  draws += addMerged(wallGeos, standMat, true, 'walls');
  draws += addMerged(seatGeos, seatMat, false, 'seats');
  draws += addMerged(roofGeos, roofMat, true, 'roof');
  draws += addMerged(metalGeos, metalMat, true, 'metal');
  draws += addMerged(brickGeos, brickMat, true, 'brick');
  draws += addMerged(creamGeos, creamMat, false, 'cream');
  if (scoreboard) draws += 4; // group parts
  if (hill && grassMat) draws += 1;
  return { draws };
}

/** Bake a soft contact-AO lightmap (canvas) for seating — used as multiply map. */
export function seatingLightmap() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.7, '#e8e4dc');
  gr.addColorStop(1, '#b0aaa0');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  // row grooves
  for (let i = 0; i < 12; i++) {
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, i * 21 + 16, 256, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 2);
  return t;
}
