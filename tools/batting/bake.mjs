// Bat-path bake (BATTING.md 3b): the bat of every batting clip in scout_clips_cricket.glb, posed by the game's own rig in a throwaway
// headless Chrome (window.__batBake in src/app3d.js), written to sixes/prototype/batpaths.js for the sim and the server replay.
// Per clip: len (s), tc (the contact frame, s), step (s) and samples [sx, sy, sz, ax, ay, az, nx, ny, nz, wx, wy, wz] in sim space relative
// to the batter's holder: the sweet spot (m), the blade's long axis toward the toe, the face normal, the width axis (units).
// node tools/batting/bake.mjs [--step 0.008333]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../mechanics/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const STEP = +opt('step', 1 / 120), OUT = path.join(ROOT, 'sixes/prototype/batpaths.js'), sleep = ms => new Promise(r => setTimeout(r, ms));
// --raw-clips: serve the raw scout_clips_cricket.glb where the game asks for the packed .mo.glb (a packed file older than its raw one)
const RAWCLIPS = process.argv.includes('--raw-clips') ? { '/sixes/prototype/assets/scout/scout_clips_cricket.mo.glb': fs.readFileSync(path.join(ROOT, 'sixes/prototype/assets/scout/scout_clips_cricket.glb')) } : {};
const srv = await serve(ROOT, RAWCLIPS), ch = await launch();
try {
  await ch.page.size(844, 390);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?nomenu&nohelp&nopre&mute&freeze');
  for (let i = 0; i < 300 && !(await ch.page.eval('!!(window.__batBake && window.__batLab && window.__batLab())')); i++) await sleep(200);
  const B = await ch.page.eval(`JSON.stringify(window.__batBake(${STEP}, ${!process.argv.includes('--no-guard')}))`, 300000), D = JSON.parse(B);
  const r5 = a => a.map(v => +v.toFixed(3));
  for (const c of Object.values(D.clips)) c.samples = c.samples.map(r5);
  const body = `// Baked by tools/batting/bake.mjs from scout_clips_cricket.glb (do not edit by hand: rerun the bake after a clip changes).
// The bat of each batting clip, per clip time step: [sweet spot x, y, z (m), long axis toward the toe, face normal, width axis] in sim space
// (x off side, y toward the keeper, z up) relative to the batter's holder, facing the bowler. Read by sim.js (the sim's bat, BATTING.md 3b).
(function (root) { const P = ${JSON.stringify({ step: +STEP.toFixed(6), guard: D.guard, clips: D.clips })};
  if (typeof module !== 'undefined') module.exports = P; else root.ScoutBatPaths = P; })(this);
`;
  fs.writeFileSync(OUT, body);
  console.log(`wrote ${OUT}: ${Object.keys(D.clips).length} clips, ${(body.length / 1024).toFixed(0)} KB; page errors ${ch.page.errors.length}`);
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
