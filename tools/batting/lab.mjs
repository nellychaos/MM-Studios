// Batting lab (BATTING.md, phase 1): the time line of a React flick in the game's own page, frame by frame, on a virtual clock.
// The page (sixes/prototype/index.html, the real main.js, sim.js and app3d bundle) runs in a throwaway headless Chrome (../mechanics/cdp.mjs).
// performance.now() and requestAnimationFrame are replaced before the page loads, so each frame is exactly 1000/fps ms of the page's own
// time, whatever the machine does. A bot batter touches down at the release, rests, then flicks: a touch stream sampled by a
// digitiser (120 Hz at 60 fps, 240 Hz at 120 fps), delivered once per frame as one pointermove with its coalesced samples, each with
// its own time stamp (core/mm-studios-input.js reads them). The flick is a minimum-jerk stroke (speed 0 at its start, as a thumb).
// The bot plans its flick so that the sim's swing starts when its timing level says (the difficulty harness players, tools/difficulty/lib.js),
// and it learns the game's own delay from flick to swing over the balls, as a player does.
// Recorded per ball: the touch-down, the flick's onset (the finger starts to move), the frame the game registers the swing, the sim's
// swing start (after back-dating), the sim's contact tick, the frame the stroke clip shows its contact frame, the first frame the
// stroke clip shows and the first frame the drawn bat moves fast (the downswing), and the first frame the drawn ball changes direction.
// node tools/batting/lab.mjs [--balls 12] [--fps 60,120] [--bowlers trundler,quick,express,offspin] [--helpers Coach,Hints,Light,Off]
//   [--skill median] [--json out.json] [--shots dir --shotBalls 2]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../mechanics/cdp.mjs';
import { CLOCK, LAB } from './labpage.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const BALLS = +opt('balls', 12), FPS = opt('fps', '60,120').split(',').map(Number), BOWLERS = opt('bowlers', 'trundler,quick,express,offspin').split(','), HELPERS = opt('helpers', 'Coach,Hints,Light,Off').split(',');
const SKILL = opt('skill', 'median'), GESTURE = opt('gesture', 'flick'), SCHEME = opt('scheme', 'react'), shotsDir = opt('shots', null), shotBalls = +opt('shotBalls', 0), W = +opt('w', 844), H = +opt('h', 390);

const sleep = ms => new Promise(r => setTimeout(r, ms));
// --raw-clips: serve the raw scout_clips_cricket.glb where the game asks for the packed .mo.glb (a packed file older than its raw one)
const RAWCLIPS = process.argv.includes('--raw-clips') ? { '/sixes/prototype/assets/scout/scout_clips_cricket.mo.glb': fs.readFileSync(path.join(ROOT, 'sixes/prototype/assets/scout/scout_clips_cricket.glb')) } : {};
const srv = await serve(ROOT, RAWCLIPS), ch = await launch(), out = { meta: { fps: FPS, bowlers: BOWLERS, helpers: HELPERS, skill: SKILL, balls: BALLS, w: W, h: H, scheme: SCHEME }, recs: [] };
try {
  await ch.page.size(W, H);
  await ch.page.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  await ch.page.goto(srv.url + `/sixes/prototype/index.html?nomenu&nohelp&touch&nopre&mute&scheme=${SCHEME}&cam=behind&venue=aussie`);
  for (let i = 0; i < 300 && !(await ch.page.eval('!!(window.__G && window.__G.S && window.__sceneReady && window.__sceneReady() && window.__batLab && window.__batLab())')); i++) await sleep(200);
  if (!(await ch.page.eval('!!window.__batLab'))) throw new Error('no window.__batLab in this build: rebuild app3d.bundle.js');
  await ch.page.eval('window.__vc.take(); window.__G.attract = false; window.__G.mode = "innings"; window.__G.paused = false; true');
  await ch.page.eval(LAB);
  let seed = 11;
  for (const fps of FPS) for (const bowler of BOWLERS) for (const helper of HELPERS) {
    await ch.page.eval(`window.__lab.config(${JSON.stringify({ fps, dig: fps >= 120 ? 240 : 120, bowler, helper, skill: SKILL, seed: seed++, scheme: SCHEME, gesture: GESTURE })}); true`);
    await ch.page.eval(`window.__lab.run(1)`); // the bowler change takes effect at the next ball: this one is not kept
    const k0 = await ch.page.eval('window.__lab.recs.length');
    await ch.page.eval(`window.__lab.run(${BALLS})`);
    const recs = await ch.page.eval(`window.__lab.recs.slice(${k0})`, 600000);
    out.recs.push(...recs.filter(r => r.bowler === bowler));
    process.stderr.write(`${fps} fps ${bowler} ${helper}: ${recs.length} balls\n`);
  }
  out.pageErrors = ch.page.errors.slice(0, 10);
  const file = opt('json', path.join(ROOT, 'tools/batting/out/lab.json')); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(out));
  console.log(`wrote ${file}: ${out.recs.length} balls; page errors ${out.pageErrors.length}`);
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
