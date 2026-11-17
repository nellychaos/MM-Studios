// Scout Swing quality tiers: the one place where the renderer and every effect read their switches (swing-perf-3, 2026-11-13).
// Three tiers by the device: phone (a touch screen under 900 px on its short side), laptop (a fine pointer on a screen up to 1800 px wide,
// or 8 cores or fewer) and desktop (the rest). The core's lite flag (MMStudiosInfra.lite: a weak device, two slow frames, or ?lowfx=1)
// adds the lite switches on top of any tier. ?q=phone|laptop|desktop (or localStorage ss.q) picks a tier by hand, for tests.
// A new effect adds its switch here, with a value for each tier, and reads Q.<switch>; it never tests the device itself.
// Presentation only: the sim and the server replay never read this.
const W = typeof window !== 'undefined' ? window : null;
const lite = !!(W && W.MMStudiosInfra && W.MMStudiosInfra.lite);
function detect() {
  if (!W) return 'desktop';
  let want = null; try { want = new URLSearchParams(location.search).get('q') || localStorage.getItem('ss.q'); } catch (e) { /* no storage */ }
  if (want === 'phone' || want === 'laptop' || want === 'desktop') return want;
  const coarse = W.matchMedia && W.matchMedia('(pointer: coarse)').matches, short = Math.min(W.screen ? W.screen.width : innerWidth, W.screen ? W.screen.height : innerHeight);
  if (coarse && short < 900) return 'phone';
  const cores = navigator.hardwareConcurrency || 4, wide = W.screen ? W.screen.width : innerWidth;
  return wide <= 1800 || cores <= 8 ? 'laptop' : 'desktop';
}
const tier = detect();
// each switch: [phone, laptop, desktop]; the lite switches below override them
const T = {
  shadows: [true, true, true],          // the sun's shadow map (world.js); off when lite
  shadowMax: [1536, 2048, 2048],        // the largest shadow map side a course look may ask for (COURSE_LOOK.shadow)
  skyOctaves: [5, 5, 5],                // cloud noise octaves in the sky dome (lite: 3)
  waterDetail: [true, true, true],      // the third ripple layer and the crest glints (lite: off, and a coarser water grid)
  motes: [260, 260, 260],               // sunlit motes round the camera (lite: 80)
  vignette: [true, true, true],         // the CSS vignette (lite: off)
  farRing: [96, 96, 96],                // segments round the far land ring (lite: 64)
  farTowns: [6, 6, 6],                  // village clusters on the far ring (lite: 3)
  farTreeK: [1, 1, 1],                  // the share of the far tree belts drawn (lite: 0.5)
  splashK: [1, 1, 1],                   // water splash particles (lite: about 0.6)
  ground: ['high', 'high', 'high'],     // the terrain shader: 'low' skips the fine mown and green grain (lite)
  treeNear: [115, 115, 115],            // trees nearer than this (m) are full trees; then the low trees
  treeCard: [230, 260, 300],            // trees farther than this (m) are flat cards (impostors, one draw call)
  treeVariants: [2, 3, 3],              // near tree shapes per species: each is a draw call and a shadow draw (3 species)
  wildlifeK: [.75, 1, 1],               // the share of the creatures drawn (wildlife.js; lite: 0.5)
  wildlifeShadows: [true, true, true],  // the creatures' soft ground shadows (wildlife.js; lite: off)
  // swing-atmosphere (atmos.js and world.js; presentation only). Each is one switch for one effect
  grade: [true, true, true],            // the colour grade per course (COURSE_LOOK g*; one shader line in every material; lite: on, it is free)
  tufts: [420, 900, 1300],              // grass, marram and heather tufts round the camera on the rough, fescue and fringe (one draw call; lite: 0)
  tuftR: [20, 28, 34],                  // the tufts' radius round the camera (m)
  gusts: [true, true, true],            // wind gusts that you can see cross the grass, the tufts and the trees (lite: on)
  cards: [.5, 1, 1],                    // the share of the soft cards: mist, sea spray, valley cloud, sun shafts (one draw call with the leaves; lite: .35)
  leaves: [90, 200, 260],               // autumn leaves that fall and blow (Longwater; in the cards' draw call; lite: 40)
  seaDetail: [true, true, true],        // the sea's swell normals, breaking foam and lace (lite: the swell lines and the shore foam only)
  beam: [true, true, true],             // the lighthouse's turning light (in the cards' draw call)
  waterfall: [true, true, true],        // a falling sheet and spray where a burn drops steeply (Arvenwald; in the cards' draw call)
  // swing-lie (lie3d.js, LIES.md; presentation only)
  lieBlades: [700, 1500, 2000],         // grass blades round the ball and Scout's feet (one draw call; lite: 250)
  lieDetail: [true, true, true],        // the terrain shader's detail near the ball: blade streaks, sand grains, bare earth, the marks of the lie (lite: off)
  // swing-props (trees, water, ground objects; presentation only). Each is one switch for one effect
  leafDetail: [1, 1, 2],                // tree crowns: 0 plain, 1 leaf clumps and a ragged edge (one noise octave), 2 the same with two octaves (lite: 0)
  waterKinds: [true, true, true],       // a pond, a lake and a stream each look their own (still and dark, wind ripples, clear and flowing; lite: off)
  waterRefl: [true, true, true],        // the hole's own trees and banks in the water (one small texture per hole; lite: off)
  waterRings: [true, true, true],       // rings that run out across the water where a ball lands (in the water shader; lite: off)
  wetBank: [true, true, true],          // a dark wet margin and a silt line at the water's edge (terrain shader; lite: off)
  rockDetail: [1, 2, 2],                // rock shape detail (1 or 2: an icosahedron's subdivisions), with lichen and moss in the vertex colour (lite: 1)
  flowerHeads: [true, true, true],      // round flower heads with a dark eye in place of square points (lite: off)
  maxDpr: [2, 2, 2]                     // the canvas pixel ratio cap
};
const k = tier === 'phone' ? 0 : tier === 'laptop' ? 1 : 2, Q = { tier, lite };
for (const n in T) Q[n] = T[n][k];
if (lite) Object.assign(Q, { shadows: false, skyOctaves: 3, waterDetail: false, motes: 80, vignette: false, farRing: 64, farTowns: 3, farTreeK: .5, splashK: .6, ground: 'low', wildlifeK: .5, wildlifeShadows: false, tufts: 0, cards: .35, leaves: 40, seaDetail: false, lieBlades: 250, lieDetail: false, treeCard: Math.min(Q.treeCard, 200), leafDetail: 0, waterKinds: false, waterRefl: false, waterRings: false, wetBank: false, rockDetail: 1, flowerHeads: false });
// dev-only: ?qx=leafDetail:0,waterRefl:0 sets single switches by hand, for an on and off cost check on the same machine and minute (tools/swing/props-cost.mjs)
if (W) { try { const qx = new URLSearchParams(location.search).get('qx'); if (qx) for (const kv of qx.split(',')) { const [n, v] = kv.split(':'); if (n in Q) Q[n] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; } } catch (e) { /* no location */ } }
if (W) W.SwingQ = Q;   // read only, for the tools (tools/perf.mjs prints the tier)
export { Q };
