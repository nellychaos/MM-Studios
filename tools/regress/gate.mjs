#!/usr/bin/env node
// The regression gate (REGRESSION.md): every check that must pass before a push to main (a production deploy) or a CLI deploy.
// `npm run gate`. The steps run one after another (one headless Chrome at a time; each tool starts and kills its own Chrome and
// server on free ports), every step runs even after a failure, and the summary lists what failed with the command to run it alone.
//   npm run gate                      all steps (about 20 minutes on a quiet machine)
//   npm run gate -- --skip perf,game  leave steps out (names below); --only <names> runs just those
// The site step builds the committed HEAD (tools/build_site.sh in a clean worktree), so commit before the gate. The other steps
// read this checkout. Logs: <tmp>/mms-gate-<time>/<step>.log
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../mechanics/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1].split(',') : null; };
const ONLY = opt('only'), SKIP = opt('skip') || [], LOGS = fs.mkdtempSync(path.join(os.tmpdir(), 'mms-gate-'));
const BUILDTOOLS = path.join(os.homedir(), 'MM Studios/buildtools/node_modules');
const NODE_PATH = fs.existsSync(path.join(ROOT, 'node_modules/esbuild')) ? path.join(ROOT, 'node_modules') : BUILDTOOLS;

// name, what it locks, and the command (cmd(url) when it needs the repo served: a static server on a free port for that step only)
const STEPS = [
  { name: 'unit', what: 'npm test: core conformance, progression, API, replays, audio, difficulty, the Sixes nets tutorial', cmd: ['npm', 'test'] },
  { name: 'game', what: 'the game suites: Smash test.js (the guided card never covers the server), Sixes test.js, placement.test.mjs (the cast rules) and runread.test.js (the green light is honest)',
    cmd: ['sh', '-c', 'node smash/test.js && cd sixes/prototype && node test.js && node placement.test.mjs && node runread.test.js'] },
  { name: 'swing', what: 'Scout Swing: golf-v3/test.js --quick (rules, holes, pins, replay, feel), playtest.mjs (a round by real touch), surface.test.mjs (no decor in water, the drawn green on the true surface, the flyby on the green, no x-ray in the cup) and qa-smoke.mjs (a Daily Round on desktop and phone, the Weekend 9)',
    cmd: ['sh', '-c', 'node golf-v3/test.js --quick && node --experimental-websocket golf-v3/playtest.mjs && node --experimental-websocket golf-v3/surface.test.mjs && node --experimental-websocket golf-v3/qa-smoke.mjs'] },
  { name: 'fuzz', what: 'fuzz.mjs: 315 random points, 558 random balls and 405 random Swing holes through the real sims, every end state valid (no NaN, no stuck ball)', cmd: ['node', 'tools/regress/fuzz.mjs'] },
  { name: 'bundle', what: 'sixes/prototype/app3d.bundle.js and audio.bundle.js are clean builds of src/', cmd: ['node', 'tools/regress/bundle_fresh.mjs'] },
  { name: 'site', what: 'the site build of HEAD, then smoke.mjs on its Smash and Sixes (3D ready, no 2D fallback, a ranked daily, no errors) and qa-smoke.mjs on its Swing', site: true },
  { name: 'perf', what: 'perf.mjs --check against tools/perf-budgets.json (needs a quiet machine)', cmd: ['node', 'tools/perf.mjs', '--check'] },
  { name: 'layout', what: 'webapp_layout.test.mjs: the iOS home-screen app fills the screen (no black bar, nothing stretched)', cmd: ['node', 'tools/webapp_layout.test.mjs'] },
  { name: 'checks', what: 'checks.mjs: Smash 3D renderer, no UI over the server or the bowler, the Sixes cast on its marks and moving', cmd: ['node', 'tools/regress/checks.mjs'] },
  { name: 'ghost', what: 'pitch_ghost.mjs --quick: no old rabbit mesh, no stacked shadow (the black circle), nobody on the pitch', serve: true,
    cmd: url => ['node', 'sixes/prototype/tools/pitch_ghost.mjs', url + '/sixes/prototype/index.html?debug', '--quick'] },
  { name: 'nonstriker', what: 'live_fixes_check.mjs nonstriker: the non-striker in his ground at the start and end of each ball, backing up 0.5 to 2.0 m at the release, never more than 2.5 m out with no call', serve: true,
    cmd: url => ['node', 'sixes/prototype/tools/live_fixes_check.mjs', url + '/sixes/prototype/index.html?debug', '--only', 'nonstriker'] },
  { name: 'camera', what: 'camcheck.mjs --check --real: the batting view at each release and after a four, no 180 degree turn', cmd: ['node', 'tools/mechanics/sixes/camcheck.mjs', '--check', '--real', '--seconds', '90'] }, // --real: a real innings with 4 s after each dead ball (the demo bowls at once, so it never reaches the settle rule),
  { name: 'baselines', what: 'baselines.mjs: the key frames of Smash, Sixes and Swing at 375x812 and 1280x800 against tools/regress/baselines', cmd: ['node', 'tools/regress/baselines.mjs', '--out', path.join(LOGS, 'frames')] }
];

const run = (name, cmd) => new Promise(res => {
  const log = fs.createWriteStream(path.join(LOGS, name + '.log')), p = spawn(cmd[0], cmd.slice(1), { cwd: ROOT, env: { ...process.env, NODE_PATH } });
  let tail = ''; const keep = d => { log.write(d); tail = (tail + d).slice(-4000); };
  p.stdout.on('data', keep); p.stderr.on('data', keep); p.on('close', code => { log.end(); res({ code, tail }); });
});
async function site() {
  const out = path.join(LOGS, 'site'), b = await run('site-build', ['sh', 'tools/build_site.sh', out]);
  if (b.code) return b;
  const srv = await serve(out); try {
    const a = await run('site', ['node', 'tools/smoke.mjs', srv.url + '/smash/', srv.url + '/sixes/', '--allow', '/api/v1']); if (a.code) return a;
    process.env.SWING_URL = srv.url + '/swing/'; try { return await run('site-swing', ['node', '--experimental-websocket', 'golf-v3/qa-smoke.mjs']); } finally { delete process.env.SWING_URL; }
  } finally { srv.close(); }
}

console.log(`MM Studios gate on ${ROOT} (logs in ${LOGS})`);
// every package in package.json must be in node_modules at its declared version: a stale checkout once lacked @resvg/resvg-js and
// two social card tests failed with no clear reason
{ const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')), bad = [];
  for (const [name, want] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
    const f = path.join(ROOT, 'node_modules', name, 'package.json');
    if (!fs.existsSync(f)) { bad.push(`${name} ${want} is missing`); continue; }
    const have = JSON.parse(fs.readFileSync(f, 'utf8')).version; if (/^\d+\.\d+\.\d+$/.test(want) && have !== want) bad.push(`${name} is ${have}, package.json wants ${want}`); }
  if (bad.length) { console.log(`\nGATE STOPPED: node_modules does not match package.json:\n${bad.map(b => '  - ' + b).join('\n')}\nRun \`npm ci\` in ${ROOT}, then run the gate again.`); process.exit(1); }
  console.log(`  deps        node_modules has the ${Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length} packages of package.json at their versions ... ok`); }
const results = [];
for (const s of STEPS) {
  if ((ONLY && !ONLY.includes(s.name)) || SKIP.includes(s.name)) continue;
  const t0 = Date.now(); process.stdout.write(`  ${s.name.padEnd(11)} ${s.what} ... `);
  const once = async () => { if (s.site) return site(); if (s.serve) { const srv = await serve(ROOT); try { return await run(s.name, s.cmd(srv.url)); } finally { srv.close(); } } return run(s.name, s.cmd); };
  // a headless Chrome that ended under the step (memory pressure, or another process) is not a result: run the step once more
  let r = await once(); if (r.code && /Chrome ended during the run|Chrome did not start|chrome did not start|the page crashed/.test(r.tail)) { process.stdout.write('Chrome ended, again ... '); r = await once(); }
  const secs = Math.round((Date.now() - t0) / 1000); results.push({ ...s, ok: r.code === 0, secs });
  console.log(`${r.code === 0 ? 'ok' : 'FAIL'} (${secs} s)`);
  if (r.code !== 0) console.log(r.tail.split('\n').filter(l => /FAIL|Error|error|not ok/.test(l)).slice(-8).map(l => '      ' + l.slice(0, 220)).join('\n') || r.tail.split('\n').slice(-6).map(l => '      ' + l).join('\n'));
}
const bad = results.filter(r => !r.ok);
console.log(`\n${bad.length ? 'GATE FAILED' : 'GATE PASSED'}: ${results.length - bad.length} of ${results.length} steps passed${bad.length ? ': ' + bad.map(r => r.name).join(', ') : ''}. Logs: ${LOGS}`);
if (bad.some(r => r.name === 'baselines')) console.log(`Frames and diffs: ${path.join(LOGS, 'frames')}. A change you want: look at the diffs, then npm run baselines:update (REGRESSION.md).`);
process.exit(bad.length ? 1 : 0);
