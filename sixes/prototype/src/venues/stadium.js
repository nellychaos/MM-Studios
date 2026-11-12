// Scout Sixes venues — restored photoreal-leaning baseline + texture / authenticity upgrades.
// City labels only (Kolkata / London NW8 / Melbourne). No real venue names, crests, or gambling ads.
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import * as THREE from 'three';
import { getFormat } from '../formats.js';
import { buildCrowd } from './crowd.js';
import { installPerfOverlay, readPerf } from './perf.js';
import { buildAuthoredStands, seatingLightmap } from './stands.js';
import { buildNets } from './nets.js';
import { applyVenueLightmaps } from './lightmaps.js';
import { buildPitchArea, patchGrass } from './pitch.js';

const TEX = 'assets/textures/';
const QUALITY = {
  low:  { shadows: false, crowdMul: 0.35, tiersDetail: 0.5, ads: true,  pbr: false, hiGrass: false, lights: false, dprCap: 1.25, shadowMap: 512 },
  med:  { shadows: true,  crowdMul: 0.85, tiersDetail: 0.8, ads: true,  pbr: true,  hiGrass: false, lights: true,  dprCap: 1.5,  shadowMap: 1024 },
  high: { shadows: true,  crowdMul: 0.9,  tiersDetail: 1.0, ads: true,  pbr: true,  hiGrass: true,  lights: true,  dprCap: 1.5,  shadowMap: 1024 }
};

// Visual keys keep the pre-regression richness; short = city label (rights-safe).
const VENUE_VIS = {
  nets: { id: 'nets', short: 'Nets', region: 'Club ground', blurb: 'Practice nets. No fielders, no running. Learn to bat.', sky: 0x9cc8e8, sun: { color: 0xfff0d8, intensity: 1.8, pos: [-35, 25, 60], hemiSky: 0xeaf4ff, hemiGround: 0x4a6a3a, hemi: 1.3 }, crowd: 0 },
  subcontinent: {
    id: 'subcontinent', short: 'Kolkata', region: 'India',
    blurb: 'T20 under lights. Dry turning track, packed stands, dusk haze.',
    sky: 0xe4eef5, skyMap: 'sky_dusk.jpg', fogNear: 160, fogFar: 520,
    sun: { color: 0xffe8c0, intensity: 1.95, pos: [55, 40, 75], hemiSky: 0xfff4dc, hemiGround: 0x9a7a50, hemi: 1.2 },
    pitchTex: 'pitch_dustbowl.png', grassTint: 0xd0c080, wear: 1.0,
    tiers: 3, crowd: 1.0, roof: 'cantilever', pavilion: false, floodlights: true, bowl: false,
    haze: true, scoreboard: false, phoneTorches: true,
    standTint: 0xb9a58a
  },
  english: {
    id: 'english', short: 'London NW8', region: 'England',
    blurb: 'Red-ball Test. Grey skies, seam-friendly, pavilion and marquees.',
    sky: 0xc5ced6, skyMap: 'sky_overcast.jpg', fogNear: 120, fogFar: 420,
    sun: { color: 0xe0e6ec, intensity: 1.2, pos: [25, 45, 55], hemiSky: 0xd0d8e0, hemiGround: 0x4a6a48, hemi: 1.35 },
    pitchTex: 'pitch_shire.png', grassTint: 0xffffff, wear: 0.55,
    tiers: 2, crowd: 0.6, roof: true, pavilion: true, floodlights: false, bowl: false,
    overcast: true, scoreboard: false, phoneTorches: false,
    standTint: 0x8f8478
  },
  aussie: {
    id: 'aussie', short: 'Melbourne', region: 'Australia',
    blurb: 'Melbourne Test. Hard light, deep bowl, wickets-first board.',
    sky: 0x7eb6dc, skyMap: 'sky_clear.jpg', fogNear: 200, fogFar: 560,
    sun: { color: 0xffd090, intensity: 1.85, pos: [-45, 30, 65], hemiSky: 0xffe0b0, hemiGround: 0x4a7a40, hemi: 1.25 },
    pitchTex: 'pitch_bowl.png', grassTint: 0xffffff, wear: 0.4,
    tiers: 4, crowd: 0.9, roof: true, pavilion: false, floodlights: true, bowl: true,
    golden: true, scoreboard: true, phoneTorches: false, hill: true,
    standTint: 0xa59a8f
  }
};

const ADS = [ // plain hoardings: no slogans, no brand affiliation lines
  { title: 'SCOUT SIXES', sub: 'Daily Field', bg: '#FF5408', fg: '#F2EBE8' },
  { title: 'SCOUT SIXES', sub: 'Nets', bg: '#0A0805', fg: '#FF5408' },
  { title: 'DAILY FIELD', sub: '12 balls', bg: '#196B8E', fg: '#F2EBE8' },
  { title: 'DAILY FIELD', sub: '3 wickets', bg: '#F2EBE8', fg: '#0A0805' },
  { title: 'SCOUT SIXES', sub: 'Ranked Innings', bg: '#2E2421', fg: '#F5C563' },
  { title: 'NETS', sub: 'Scout Sixes', bg: '#6CBFA0', fg: '#0A0805' }
];

function canvasTex(w, h, fn, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso || 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}

function loadTex(path, opts = {}) {
  return new Promise(resolve => {
    const loader = new THREE.TextureLoader();
    // Prefer data-URI pack — required for reliable file:// loads on Nelson's Mac
    const src = (typeof window !== 'undefined' && window.SCOUT_TEX && window.SCOUT_TEX[path]) || (TEX + path);
    loader.load(src, tex => {
      tex.colorSpace = opts.linear ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
      tex.anisotropy = opts.aniso || 4;
      if (opts.repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(opts.repeat[0], opts.repeat[1]); }
      if (opts.normal) tex.colorSpace = THREE.NoColorSpace;
      resolve(tex);
    }, undefined, () => resolve(null));
  });
}

function adBoardTex(ad, w = 512, h = 128) {
  return canvasTex(w, h, g => {
    g.fillStyle = ad.bg; g.fillRect(0, 0, w, h);
    g.fillStyle = ad.fg;
    g.font = 'bold 48px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ad.title, w / 2, h / 2 - 14);
    g.font = '600 22px system-ui,sans-serif'; g.globalAlpha = 0.85;
    g.fillText(ad.sub, w / 2, h / 2 + 28);
    g.globalAlpha = 1;
    g.fillStyle = ad.fg === '#FF5408' ? '#FF5408' : (ad.bg === '#FF5408' ? '#F2EBE8' : '#FF5408');
    g.fillRect(0, h - 6, w, 6);
  });
}

function stripeOverlay() {
  return canvasTex(512, 512, g => {
    g.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.04)';
      g.fillRect(i * 32, 0, 32, 512);
    }
  }, { repeat: [8, 8] });
}

/** Melbourne in-world board: wickets-first (HUD stays runs-first). */
function scoreboardTex(wicketsFirst, line) {
  return canvasTex(1024, 512, g => {
    g.fillStyle = '#12141a'; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#1e2833'; g.fillRect(24, 24, 976, 464);
    // LED-ish scanlines
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let y = 24; y < 488; y += 4) g.fillRect(24, y, 976, 1);
    g.fillStyle = '#F5C563';
    g.font = '800 160px "Barlow Condensed",Impact,system-ui,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(wicketsFirst ? '2/47' : '47/2', 512, 250);
    g.fillStyle = '#F2EBE8';
    g.font = '700 48px system-ui,sans-serif';
    g.fillText('SCOUT', 512, 370);
    g.fillStyle = '#A9AEB2';
    g.font = '600 32px system-ui,sans-serif';
    g.fillText(line || 'BOXING DAY · 16.3 ov', 512, 430);
  });
}

/** Paint simple baked AO into vertex colours (darker near ground / outer rim). */
function paintVertexAO(geo, opts = {}) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const zMin = opts.zMin ?? 0, zMax = opts.zMax ?? 8;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (z - zMin) / (zMax - zMin + 1e-6)));
    const ao = 0.55 + 0.45 * t; // darker low
    col[i * 3] = ao; col[i * 3 + 1] = ao; col[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

export function getVenueVis(vid) { return VENUE_VIS[vid] || VENUE_VIS.aussie; }
export function getQuality(name) { return QUALITY[name] || QUALITY.med; }
export { VENUE_VIS, QUALITY, readPerf };

export async function buildStadium(THREE_ns, world, scene, renderer, C, vid, qualityName = 'med') {
  while (world.children.length) {
    const o = world.children.pop();
    o.traverse?.(c => {
      c.geometry?.dispose?.();
      if (c.material) {
        const ms = Array.isArray(c.material) ? c.material : [c.material];
        ms.forEach(m => { m.map?.dispose?.(); m.normalMap?.dispose?.(); m.roughnessMap?.dispose?.(); m.dispose?.(); });
      }
    });
  }
  const Q = getQuality(qualityName);
  HK.__netsFade = null;
  if (vid === 'nets') { installPerfOverlay(renderer); return buildNets(THREE, world, scene, renderer, C, { ...Q, name: qualityName }, loadTex, canvasTex); }
  const V0 = getVenueVis(vid), FMT = getFormat(vid);
  const V = FMT.format === 'T20'
    ? { ...V0, sky: 0x24304f, fogNear: 140, fogFar: 520, haze: true, phoneTorches: true,
        sun: { ...V0.sun, color: 0xf2f4ff, intensity: 1.55, hemiSky: 0x9fb0d8, hemiGround: 0x2e4a2a, hemi: 1.0 } }
    : V0;
  const R = C.boundaryR;

  installPerfOverlay(renderer);

  // ---- lighting ----
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = V.overcast ? 1.25 : 1.1;
  scene.background = new THREE.Color(V.sky);
  scene.fog = new THREE.Fog(V.sky, V.fogNear, V.fogFar);
  scene.children.filter(c => c.userData && c.userData._stadiumLight).forEach(c => scene.remove(c));

  const hemi = new THREE.HemisphereLight(V.sun.hemiSky, V.sun.hemiGround, V.sun.hemi);
  hemi.userData._stadiumLight = true; scene.add(hemi);
  const sun = new THREE.DirectionalLight(V.sun.color, V.sun.intensity);
  sun.position.set(...V.sun.pos); sun.userData._stadiumLight = true;
  if (Q.shadows) {
    sun.castShadow = true;
    const sm = Q.shadowMap || 1024;
    sun.shadow.mapSize.set(sm, sm);
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
    const e = 36; // pitch-focused frustum (§13)
    sun.shadow.camera.left = -e; sun.shadow.camera.right = e;
    sun.shadow.camera.top = e; sun.shadow.camera.bottom = -e;
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.04;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } else { renderer.shadowMap.enabled = false; }
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xb0c8e0, V.overcast ? 0.55 : 0.25);
  fill.position.set(-V.sun.pos[0] * 0.4, -V.sun.pos[1] * 0.3, V.sun.pos[2] * 0.6);
  fill.userData._stadiumLight = true; scene.add(fill);

  // ---- sky dome: canvas gradient (reliable) + optional CC0 equirect as scene.environment ----
  {
    // Board C / venue mood gradients (always visible, including SwiftShader capture)
    const stops = V.overcast
      ? [[0, '#9EA6AA'], [0.55, '#C3C8C8'], [1, '#DADBD5']]
      : (FMT.format === 'T20'
        ? [[0, '#3E3566'], [0.45, '#8A5C7E'], [0.75, '#E59A6B'], [1, '#F6C987']]
        : (V.golden
          ? [[0, '#1D5FB0'], [0.45, '#4D93D8'], [1, '#A9D2F0']]
          : [[0, '#7eb6dc'], [0.6, '#b8d4ea'], [1, '#e8f0f6']]));
    const gradTex = canvasTex(8, 256, g => {
      const gr = g.createLinearGradient(0, 0, 0, 256);
      stops.forEach(([o, c]) => gr.addColorStop(o, c));
      g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(V.overcast ? 420 : 500, 32, 16),
      new THREE.MeshBasicMaterial({ map: gradTex, side: THREE.BackSide, fog: false })
    );
    world.add(dome);
    scene.background = new THREE.Color(V.sky);
    // CC0 Poly Haven tonemapped JPG kept as environment for PBR reflections (non-critical if missing)
    if (V.skyMap && Q.pbr) {
      const skyTex = await loadTex(V.skyMap);
      if (skyTex) {
        skyTex.mapping = THREE.EquirectangularReflectionMapping;
        skyTex.colorSpace = THREE.SRGBColorSpace;
        scene.environment = skyTex;
      }
    }
  }

  // ---- textures ----
  const [grassDiff, pitchDiff, pitchNor, concrete, concreteHi, seats, brick, roofDiff, woodDiff, facade] = await Promise.all([
    loadTex('grass_hi_diff.jpg', { repeat: [18, 18] }),
    loadTex(V.pitchTex),
    loadTex('pitch_nor.png', { normal: true }),
    loadTex('concrete_diff.png', { repeat: [4, 2] }),
    loadTex('concrete_hi_diff.jpg', { repeat: [6, 3] }),
    loadTex('seats.png', { repeat: [8, 2] }),
    loadTex('brick_diff.jpg', { repeat: [3, 2] }),
    loadTex('roof_diff.jpg', { repeat: [4, 2] }),
    loadTex('wood_diff.jpg', { repeat: [2, 2] }),
    loadTex('facade_diff.jpg', { repeat: [2, 1] })
  ]);
  const standAlbedo = concreteHi || concrete;

  // Matte outfield (Lambert — no specular hotspots)
  const grassMat = new THREE.MeshLambertMaterial({ map: grassDiff || undefined, color: V.grassTint });
  const field = new THREE.Mesh(new THREE.CircleGeometry(R + 10, 96), grassMat);
  field.receiveShadow = Q.shadows; field.userData.lmGround = true; world.add(field);

  // v22: mowing stripes now live in the grass shader (pitch.js patchGrass) — no overlay draw

  const apron = new THREE.Mesh(
    new THREE.RingGeometry(R + 10, R + 34, 96),
    new THREE.MeshLambertMaterial({ color: new THREE.Color(V.grassTint).multiplyScalar(0.55) })
  );
  apron.position.z = -0.01; apron.userData.lmGround = true; apron.receiveShadow = Q.shadows; world.add(apron);

  const rope = new THREE.Mesh(
    new THREE.TorusGeometry(R, 0.12, 8, 160),
    new THREE.MeshLambertMaterial({ color: 0xf2ebe8 })
  );
  rope.position.z = 0.1; rope.castShadow = Q.shadows; world.add(rope);

  // v25 fielding-restriction "30-yard circle": two semicircles of radius 30 yd (27.43 m) centred on each middle stump, joined by
  // straight lines parallel to the pitch (was a single 27 m circle round the pitch centre). Same R as config.fieldSets.circleR / sim.inCircle.
  const ringGeo = (() => { const Rc = (C.fieldSets && C.fieldSets.circleR) || 27.43, sy = C.stumpsY, hw = 0.06;
    const loop = (r, path) => { path.moveTo(r, sy); path.absarc(0, sy, r, 0, Math.PI, false); path.lineTo(-r, -sy); path.absarc(0, -sy, r, Math.PI, 2 * Math.PI, false); path.lineTo(r, sy); return path; };
    const shape = loop(Rc + hw, new THREE.Shape()); shape.holes.push(loop(Rc - hw, new THREE.Path())); return new THREE.ShapeGeometry(shape, 64); })();
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: FMT.circle ? 0.75 : 0, depthWrite: false })
  ); ring.userData.circle30 = true;
  ring.position.z = 0.015; ring.visible = !!FMT.circle; world.add(ring);

  // Sightscreens — format-correct, unlit so colour is exact
  {
    const ssMat = new THREE.MeshBasicMaterial({ color: FMT.sightscreen });
    const legMat = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
    for (const sgn of [1, -1]) {
      const g = new THREE.Group();
      const board = new THREE.Mesh(new THREE.BoxGeometry(16, 0.4, 6.5), ssMat);
      board.position.z = 3.6; board.userData.prop = 'ss' + sgn; g.add(board);
      for (const x of [-7, 0, 7]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.6), legMat);
        l.position.set(x, 0, 0.3); l.userData.prop = 'ssleg' + sgn + '_' + x; g.add(l);
      }
      g.position.set(0, sgn * (R + 4), 0); g.userData.sightscreen = true; world.add(g);
    }
  }

  // Pitch strip + square + wear map (v22, src/venues/pitch.js; per-venue config.venues[vid].pitchChar)
  const pitchArea = buildPitchArea(world, C, vid, Q, V, pitchNor);

  // Laws-scale crease markings (§7.2)
  {
    const wm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const line = (x1, y1, x2, y2, w = 0.05) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.abs(x2 - x1) || w, Math.abs(y2 - y1) || w), wm
      );
      m.position.set((x1 + x2) / 2, -(y1 + y2) / 2, 0.02); world.add(m);
    };
    for (const sy of [1, -1]) {
      const y = sy * C.stumpsY;
      // Popping crease 1.22 m in front, ≥ 3.66 m wide
      line(-1.83, y - sy * 1.22, 1.83, y - sy * 1.22);
      // Bowling crease through stumps: 2.64 m
      line(-1.32, y, 1.32, y);
      // Return creases ±1.32 m from middle
      line(-1.32, y - sy * 1.22, -1.32, y + sy * 1.22);
      line(1.32, y - sy * 1.22, 1.32, y + sy * 1.22);
      if (FMT.circle) {
        line(-0.89, y - sy * 1.22, -0.89, y - sy * 0.35, 0.04);
        line(0.89, y - sy * 1.22, 0.89, y - sy * 0.35, 0.04);
      }
    }
    // Protected area tint
    const prot = new THREE.Mesh(
      new THREE.PlaneGeometry(1.22, 20.12 - 2.44),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, depthWrite: false })
    );
    prot.position.z = 0.016; world.add(prot);
  }

  // Stumps + two bails per end
  {
    const sm = new THREE.MeshStandardMaterial({ color: 0xf4ecd2, roughness: 0.7 });
    const halfW = C.stumpHalfW || 0.1143, h = C.stumpH || 0.711;
    // striker's end (sy=1) is owned by src/stumps.js (physics stumps + bails) when __dynStumps; a static copy here left a
    // stray stump + shadow behind after a bowled cartwheel.
    const ends = (typeof window !== 'undefined' && HK.__dynStumps) ? [-1] : [1, -1];
    for (const sy of ends) for (const dx of [-halfW, 0, halfW]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h, 8), sm);
      st.rotation.x = Math.PI / 2; st.position.set(dx, -sy * C.stumpsY, h / 2);
      st.castShadow = Q.shadows; world.add(st);
    }
    for (const sy of ends) for (const side of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(halfW * 0.95, 0.018, 0.018), sm);
      b.position.set(side * halfW * 0.5, -sy * C.stumpsY, h + 0.01);
      b.userData.bail = true; world.add(b);
    }
  }

  // Ads
  if (Q.ads) {
    const nBoards = 28;
    for (let i = 0; i < nBoards; i++) {
      const a = (i / nBoards) * Math.PI * 2 + 0.05;
      const ad = ADS[i % ADS.length];
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(7.2, 1.6),
        new THREE.MeshLambertMaterial({ map: adBoardTex(ad), side: THREE.DoubleSide })
      );
      const r = R - 1.2;
      board.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.95);
      board.up.set(0, 0, 1); board.lookAt(0, 0, 0.95);
      board.castShadow = Q.shadows; board.userData.prop = 'ad' + i; world.add(board);
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.08, 1.7),
        new THREE.MeshLambertMaterial({ color: 0x2e2421 })
      );
      post.position.set(Math.cos(a) * (r + 0.05), Math.sin(a) * (r + 0.05), 0.85); post.userData.prop = 'adpost' + i; world.add(post);
    }
  }

  // ---- authored stands (tiered seats, roofs, towers, pavilion, scoreboard) ----
  const tiers = V.tiers;
  const standCol = new THREE.Color(C.venues?.[vid]?.stands || V.standTint || 0xa59a8f);
  const aoSeat = seatingLightmap();
  const standMat = Q.pbr
    ? new THREE.MeshStandardMaterial({
        map: standAlbedo || undefined, color: standCol, roughness: 0.92, metalness: 0.02,
        side: THREE.DoubleSide, vertexColors: true
      })
    : new THREE.MeshLambertMaterial({
        map: standAlbedo || undefined, color: standCol, side: THREE.DoubleSide, vertexColors: true
      });
  const seatMat = new THREE.MeshLambertMaterial({
    map: seats || aoSeat, color: 0xffffff, side: THREE.DoubleSide, vertexColors: true
  });
  const roofMat = Q.pbr
    ? new THREE.MeshStandardMaterial({
        map: roofDiff || undefined, color: V.golden ? 0x8a9098 : 0x9a8a7a,
        roughness: 0.7, metalness: 0.15, side: THREE.DoubleSide, vertexColors: true
      })
    : new THREE.MeshLambertMaterial({ map: roofDiff || undefined, color: 0x8a9098, side: THREE.DoubleSide, vertexColors: true });
  const brickMat = Q.pbr
    ? new THREE.MeshStandardMaterial({ map: brick || undefined, color: brick ? 0xffffff : 0x8E4A3A, roughness: 0.85, vertexColors: true })
    : new THREE.MeshLambertMaterial({ map: brick || undefined, color: brick ? 0xffffff : 0x8E4A3A, vertexColors: true });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb0b4b8, metalness: 0.55, roughness: 0.4, vertexColors: true });
  const creamMat = new THREE.MeshLambertMaterial({ color: 0xf2eee4, vertexColors: true });
  const facadeMat = new THREE.MeshLambertMaterial({ map: facade || undefined, color: facade ? 0x888888 : 0x1a1c1f });

  const boardTex = (V.scoreboard || FMT.scoreStyle === 'wickets-first')
    ? scoreboardTex(FMT.scoreStyle === 'wickets-first', FMT.boardLine || 'BOXING DAY · 16.3 ov')
    : null;

  buildAuthoredStands(world, {
    R, tiers, bowl: !!V.bowl, segs: Math.round(48 * Q.tiersDetail), // baked per quality (assets/lightmaps/<venue>_<q>.js)
    roof: !!V.roof, cantilever: FMT.format === 'T20',
    pavilion: !!V.pavilion,
    scoreboard: !!(V.scoreboard || FMT.scoreStyle === 'wickets-first'),
    floodlights: !!(V.floodlights && Q.lights),
    hill: !!V.hill, grassMat,
    Q, standMat, seatMat, roofMat, brickMat, metalMat, creamMat, facadeMat,
    boardTex
  });

  // Spot fill from towers (T20 / golden evening) — lights only, meshes are authored
  if (V.floodlights && Q.lights && Q.pbr) {
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const r = R + 50;
      const fl = new THREE.SpotLight(0xfff5e0, V.golden ? 1.2 : (FMT.format === 'T20' ? 0.95 : 0.55), 200, 0.55, 0.4);
      fl.position.set(Math.cos(a) * r, Math.sin(a) * r, 32);
      fl.target.position.set(0, 0, 0); world.add(fl); world.add(fl.target);
      fl.userData._stadiumLight = true;
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(5.5, 2.4),
        new THREE.MeshBasicMaterial({ color: 0xfff5e0 })
      );
      glow.position.set(Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99, 32.5);
      glow.up.set(0, 0, 1); glow.lookAt(0, 0, 10); world.add(glow);
    }
  }

  // Crowd — dense colourful cards (restored liveliness) + atlas rabbit silhouettes on top
  const crowdN = Math.round(1600 * V.crowd * Q.crowdMul);
  {
    const cg = new THREE.PlaneGeometry(0.7, 1.15);
    const cm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthWrite: true, vertexColors: true });
    const crowd = new THREE.InstancedMesh(cg, cm, crowdN);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Natural fur + clothing accents (never Scout orange #FF5408)
    const palette = [0xf7f4ef, 0xe8dcc8, 0xc9b8a0, 0xa89070, 0x6b5a48, 0x2e2a26, 0x1f2a44, 0xe9e4d8, 0x7a2e2e, 0x2f7dd1, 0xe6457a, 0xf4d35e, 0x1e5c3a, 0xffffff];
    for (let i = 0; i < crowdN; i++) {
      const a = rnd() * Math.PI * 2, tier = Math.floor(rnd() * tiers);
      const r = R + 37 + tier * 10 + rnd() * 8;
      const z = tier * (V.bowl ? 6.2 : 5.2) + 1.25 + (r - (R + 37 + tier * 10)) * 0.5;
      m4.makeRotationFromEuler(new THREE.Euler(Math.PI / 2, 0, a + Math.PI / 2)).setPosition(Math.cos(a) * r, Math.sin(a) * r, z);
      crowd.setMatrixAt(i, m4);
      crowd.setColorAt(i, col.setHex(palette[Math.floor(rnd() * palette.length)]));
    }
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    world.add(crowd);
  }
  // Extra rabbit-shaped atlas layer (fewer, larger) for close reads
  {
    const rabbits = buildCrowd(THREE, {
      count: Math.round(crowdN * 0.35), tiers: V.tiers, boundaryR: R, bowl: !!V.bowl,
      seed: vid === 'english' ? 3 : (vid === 'aussie' ? 7 : 11),
      torch: !!(V.phoneTorches && FMT.format === 'T20')
    });
    world.add(rabbits.mesh);
  }

  if (V.haze) {
    const haze = new THREE.Mesh(
      new THREE.CircleGeometry(R + 20, 32),
      new THREE.MeshBasicMaterial({
        color: V.overcast ? 0xd6d8d2 : 0xd8c08a,
        transparent: true, opacity: 0.12, depthWrite: false
      })
    );
    haze.position.z = 0.5; world.add(haze);
  }

  const lm = await applyVenueLightmaps(world, vid, qualityName);
  { // outfield shader goes on after the bake patch (lightmaps clones materials)
    const sd = new THREE.Vector3(...V.sun.pos).normalize();
    const U = HK.__dbgNoGrass ? { gTime: {} } : patchGrass(field.material, pitchArea.P, { lite: qualityName === 'low', wearTex: pitchArea.wearTex, E: pitchArea.E, sunDir: sd });
    field.onBeforeRender = () => { U.gTime.value = performance.now() / 1000; };
  }
  HK.__stadiumMeta = { lightmap: lm, venue: vid, city: V.short, format: FMT.format, crowdN, quality: qualityName };
  return { quality: qualityName, venue: vid, lights: { sun, hemi }, crowdN, city: V.short };
}

export function applyQualityToRenderer(renderer, qualityName) {
  const Q = getQuality(qualityName);
  const W = innerWidth, H = innerHeight;
  let pr = Math.min(Q.dprCap, devicePixelRatio || 1);
  if (W * H * pr * pr > 2.2e6) pr = Math.max(1, Math.sqrt(2.2e6 / (W * H)));
  renderer.setPixelRatio(pr);
  renderer.setSize(W, H, false);
  return pr;
}
