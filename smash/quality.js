// Scout Smash quality tiers: the one place where the renderer and the venue read their effect switches (smash-polish, 2026-11-19).
// The pattern is Scout Swing's (golf-v3/quality.js). Three tiers by the device: phone (a touch screen under 900 px on its short side),
// laptop (a screen up to 1800 px wide, or 8 cores or fewer) and desktop (the rest). The core's lite flag (MMStudiosInfra.lite: a weak
// device, two slow frames, or ?lowfx=1) adds the lite switches on top of any tier. ?q=phone|laptop|desktop (or localStorage sm.q) picks a
// tier by hand, for tests; ?qx=shadows:false,trail:0 sets single switches, for an on and off cost check on the same machine and minute.
// A new effect adds its switch here, with a value for each tier, and reads Q.<switch>; it never tests the device itself.
// Presentation only: the sim, the replays and the server never read this. Sixes builds the same venues (smash/venue3d.js) without Q,
// so every switch below is off there.
const W = typeof window !== 'undefined' ? window : null;
const lite = !!(W && W.MMStudiosInfra && W.MMStudiosInfra.lite);
function detect() {
  if (!W) return 'desktop';
  let want = null; try { want = new URLSearchParams(location.search).get('q') || localStorage.getItem('sm.q'); } catch (e) { /* no storage */ }
  if (want === 'phone' || want === 'laptop' || want === 'desktop') return want;
  const coarse = W.matchMedia && W.matchMedia('(pointer: coarse)').matches, short = Math.min(W.screen ? W.screen.width : innerWidth, W.screen ? W.screen.height : innerHeight);
  if (coarse && short < 900) return 'phone';
  const cores = navigator.hardwareConcurrency || 4, wide = W.screen ? W.screen.width : innerWidth;
  return wide <= 1800 || cores <= 8 ? 'laptop' : 'desktop';
}
const tier = detect();
// each switch: [phone, laptop, desktop]; the lite switches below override them
const T = {
  shadows: [true, true, true],      // the players' sun shadows: their real shape cast on the court (one small silhouette pass; lite: the old round blob)
  shadowRes: [256, 384, 512],       // the silhouette texture's side (px)
  netShadow: [true, true, true],    // the net's shadow on the court in the sun (court shader, no draw call)
  trail: [true, true, true],        // the ball's trail: a soft ribbon that tapers and fades (one draw call; off: the old thin line)
  swingArc: [true, true, true],     // the racquet head's sweep in a fast swing, both players in one mesh (one draw call, only while someone swings)
  puffs: [true, true, true],        // bounce puffs: clay dust, grass flecks, chalk off a line, a scuff on a hard court (round soft points, one draw call)
  courtFine: [true, true, true],    // the court shader's fine detail: grass blades and clipping lines, clay grit and drag lines, acrylic sand sparkle (lite: off)
  air: [true, true, true]           // the air round each lamp at night and indoors: a soft additive halo (one draw call, only where there are lamps; lite: off)
};
const k = tier === 'phone' ? 0 : tier === 'laptop' ? 1 : 2, Q = { tier, lite };
for (const n in T) Q[n] = T[n][k];
if (lite) Object.assign(Q, { shadows: false, courtFine: false, air: false });
if (W) { try { const qx = new URLSearchParams(location.search).get('qx'); if (qx) for (const kv of qx.split(',')) { const [n, v] = kv.split(':'); if (n in Q) Q[n] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; } } catch (e) { /* no location */ } }
if (W) W.SmashQ = Q;   // read only, for the tools
export { Q };
