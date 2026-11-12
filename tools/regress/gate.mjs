#!/usr/bin/env node
// The regression gate (REGRESSION.md): every check that must pass before a push to main (a production deploy) or a CLI deploy.
// `npm run gate`. The steps run one after another (one headless Chrome at a time; each tool starts and kills its own Chrome and
// server on free ports), every step runs even after a failure, and the summary lists what failed with the command to run it alone.
//   npm run gate                      all steps (about 20 minutes on a quiet machine)
//   npm run gate -- --skip perf,game  leave steps out (names below); --only <names> runs just those
//   npm run gate -- --since <commit>  only the steps whose inputs changed since a green commit (the unit step always runs); --since
//                                     last: the commit of the last full GATE PASSED in this repository. Before a push to main, run
//                                     the full gate, or --since the commit the last full gate passed on
//   --files a,b                       as --since, with these changed files (to plan the gate for a branch or a merge)
//   --plan                            print the steps that would run (and why the others would not), then stop
//   --no-wait                         stop at once when another heavy job (a gate, perf, the baselines, the nightly) holds the lock
// One heavy job at a time on this machine: the gate waits for ~/.mms-heavy.lock (tools/regress/lock.mjs).
// The site step builds the committed HEAD (tools/build_site.sh in a clean worktree), so commit before the gate. The other steps
// read this checkout. Logs: <tmp>/mms-gate-<time>/<step>.log
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { serve } from '../mechanics/cdp.mjs';
import { heavyLock } from './lock.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1].split(',') : null; };
const ONLY = opt('only'), SKIP = opt('skip') || [], SINCE = opt('since') && opt('since')[0], LOGS = argv.includes('--plan') ? '(none: --plan)' : fs.mkdtempSync(path.join(os.tmpdir(), 'mms-gate-'));
const BUILDTOOLS = path.join(os.homedir(), 'MM Studios/buildtools/node_modules');
const NODE_PATH = fs.existsSync(path.join(ROOT, 'node_modules/esbuild')) ? path.join(ROOT, 'node_modules') : BUILDTOOLS;

// the inputs of each step for --since: a step runs when a changed file starts with one of them. SHARED is every step's input (the
// platform, the launchers, the gate itself, the packages): a change there runs everything.
const SHARED = ['core/', 'package.json', 'package-lock.json', 'tools/smoke.mjs', 'tools/mechanics/cdp.mjs', 'tools/chrome.cjs', 'tools/regress/gate.mjs', 'tools/regress/lock.mjs'];
const SMASH = ['smash/'], SIXES = ['sixes/'], SWING = ['golf-v3/', 'golf/', 'tools/swing/'], HUB = ['index.html', 'hub/', 'privacy/', 'api/', 'vercel.json', 'dev.js'];
// name, what it locks, and the command (cmd(url) when it needs the repo served: a static server on a free port for that step only)
const STEPS = [
  { name: 'unit', inputs: null,  what: 'npm test: core conformance, progression, API, replays, audio, the quick difficulty curves, the Sixes nets tutorial', cmd: ['npm', 'test'] },
  { name: 'curves', inputs: [...SMASH, ...SIXES, ...SWING, 'tools/difficulty/', 'core/mm-studios-rewards.js'], what: 'difficulty/check.js: every difficulty curve of DIFFICULTY.md on the real sims, the heavy Sixes Daily curves too (npm test runs the quick ones)', cmd: ['node', 'tools/difficulty/check.js'] },
  { name: 'game', inputs: [...SMASH, ...SIXES],  what: 'the game suites: Smash test.js (the guided card never covers the server), Sixes test.js, placement.test.mjs (the cast rules) and runread.test.js (the green light is honest)',
    cmd: ['sh', '-c', 'node smash/test.js && cd sixes/prototype && node test.js && node placement.test.mjs && node runread.test.js'] },
  { name: 'swing', inputs: SWING,  what: 'Scout Swing: golf-v3/test.js --quick (rules, holes, pins, replay, feel), playtest.mjs (a round by real touch), surface.test.mjs (no decor in water, the drawn green on the true surface, the flyby on the green, no x-ray in the cup) and qa-smoke.mjs (a Daily Round on desktop and phone, the Weekend 9)',
    cmd: ['sh', '-c', 'node golf-v3/test.js --quick && node --experimental-websocket golf-v3/playtest.mjs && node --experimental-websocket golf-v3/surface.test.mjs && node --experimental-websocket golf-v3/qa-smoke.mjs'] },
  { name: 'fuzz', inputs: [...SMASH, ...SIXES, ...SWING, 'tools/regress/fuzz.mjs'],  what: 'fuzz.mjs: 315 random points, 558 random balls and 405 random Swing holes through the real sims, every end state valid (no NaN, no stuck ball)', cmd: ['node', 'tools/regress/fuzz.mjs'] },
  { name: 'bundle', inputs: ['sixes/prototype/', 'tools/regress/bundle_fresh.mjs'],  what: 'sixes/prototype/app3d.bundle.js and audio.bundle.js are clean builds of src/', cmd: ['node', 'tools/regress/bundle_fresh.mjs'] },
  { name: 'site', inputs: [...SMASH, ...SIXES, ...SWING, ...HUB, 'tools/build_site.sh', 'tools/regress/hooks_check.mjs'],  what: 'the site build of HEAD, then smoke.mjs on its Smash and Sixes (3D ready, no 2D fallback, a ranked daily, no errors), hooks_check.mjs on its Sixes (no sim state on window on a live host) and qa-smoke.mjs on its Swing', site: true },
  { name: 'perf', inputs: [...SMASH, ...SIXES, ...SWING, 'tools/perf.mjs', 'tools/perf-budgets.json'],  what: 'perf.mjs --check against tools/perf-budgets.json (needs a quiet machine)', cmd: ['node', 'tools/perf.mjs', '--check'] },
  { name: 'layout', inputs: [...SMASH, ...SIXES, ...SWING, ...HUB, 'tools/webapp_layout.test.mjs'],  what: 'webapp_layout.test.mjs: the iOS home-screen app fills the screen (no black bar, nothing stretched)', cmd: ['node', 'tools/webapp_layout.test.mjs'] },
  { name: 'checks', inputs: [...SMASH, ...SIXES, 'tools/regress/checks.mjs', 'tools/regress/clock.mjs'],  what: 'checks.mjs: Smash 3D renderer, no UI over the server or the bowler, the Sixes cast on its marks and moving', cmd: ['node', 'tools/regress/checks.mjs'] },
  { name: 'ghost', inputs: [...SIXES],  what: 'pitch_ghost.mjs --quick: no old rabbit mesh, no stacked shadow (the black circle), nobody on the pitch', serve: true,
    cmd: url => ['node', 'sixes/prototype/tools/pitch_ghost.mjs', url + '/sixes/prototype/index.html?debug', '--quick'] },
  { name: 'nonstriker', inputs: [...SIXES],  what: 'live_fixes_check.mjs nonstriker: the non-striker in his ground at the start and end of each ball, backing up 0.5 to 2.0 m at the release, never more than 2.5 m out with no call', serve: true,
    cmd: url => ['node', 'sixes/prototype/tools/live_fixes_check.mjs', url + '/sixes/prototype/index.html?debug', '--only', 'nonstriker'] },
  { name: 'camera', inputs: [...SIXES, 'tools/mechanics/sixes/'],  what: 'camcheck.mjs --check --real: the batting view at each release and after a four, no 180 degree turn', cmd: ['node', 'tools/mechanics/sixes/camcheck.mjs', '--check', '--real', '--seconds', '90'] }, // --real: a real innings with 4 s after each dead ball (the demo bowls at once, so it never reaches the settle rule),
  { name: 'baselines', inputs: [...SMASH, ...SIXES, ...SWING, 'tools/regress/baselines', 'tools/regress/clock.mjs', 'tools/regress/png.mjs'],  what: 'baselines.mjs: the key frames of Smash, Sixes and Swing at 375x812 and 1280x800 against tools/regress/baselines', cmd: ['node', 'tools/regress/baselines.mjs', '--out', path.join(LOGS, 'frames')] }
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
    const h = await run('site-hooks', ['node', 'tools/regress/hooks_check.mjs', srv.url + '/sixes/']); if (h.code) return h;
    process.env.SWING_URL = srv.url + '/swing/'; try { return await run('site-swing', ['node', '--experimental-websocket', 'golf-v3/qa-smoke.mjs']); } finally { delete process.env.SWING_URL; }
  } finally { srv.close(); }
}

console.log(`MM Studios gate on ${ROOT} (logs in ${LOGS})`);
// every package in package.json must be in node_modules at its declared version: a stale checkout once lacked @resvg/resvg-js and
// two social card tests failed with no clear reason
if (!argv.includes('--plan')) { const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')), bad = [];
  for (const [name, want] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
    const f = path.join(ROOT, 'node_modules', name, 'package.json');
    if (!fs.existsSync(f)) { bad.push(`${name} ${want} is missing`); continue; }
    const have = JSON.parse(fs.readFileSync(f, 'utf8')).version; if (/^\d+\.\d+\.\d+$/.test(want) && have !== want) bad.push(`${name} is ${have}, package.json wants ${want}`); }
  if (bad.length) { console.log(`\nGATE STOPPED: node_modules does not match package.json:\n${bad.map(b => '  - ' + b).join('\n')}\nRun \`npm ci\` in ${ROOT}, then run the gate again.`); process.exit(1); }
  console.log(`  deps        node_modules has the ${Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length} packages of package.json at their versions ... ok`); }
// --since: the files changed since that commit (committed, uncommitted and new), and the steps they reach
const GREEN = path.join(execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim().replace(/^(?!\/)/, ROOT + '/'), 'mms-gate-green');
let changed = opt('files');
if (SINCE) {
  const since = SINCE === 'last' ? (fs.existsSync(GREEN) ? fs.readFileSync(GREEN, 'utf8').trim() : null) : SINCE;
  if (!since) { console.log(`\nGATE STOPPED: --since last needs a full GATE PASSED in this repository first (${GREEN} is missing). Run the full gate.`); process.exit(1); }
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  try { git('rev-parse', '--verify', since + '^{commit}'); } catch (e) { console.log(`\nGATE STOPPED: --since ${since} is not a commit here.`); process.exit(1); }
  changed = [...new Set([...git('diff', '--name-only', since, 'HEAD'), ...git('diff', '--name-only', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')])];
  console.log(`  since       ${since.slice(0, 9)}${SINCE === 'last' ? ' (the last full GATE PASSED)' : ''}: ${changed.length} files changed${changed.length ? ' (' + changed.slice(0, 6).join(', ') + (changed.length > 6 ? ', ...' : '') + ')' : ''}`);
}
const reach = s => { if (!changed || !s.inputs) return null; const hit = changed.find(f => [...SHARED, ...s.inputs].some(i => f === i || f.startsWith(i)));
  return hit ? null : 'no input changed'; }; // null: the step runs
if (argv.includes('--plan')) { for (const s of STEPS) { const w = (ONLY && !ONLY.includes(s.name)) ? 'not in --only' : SKIP.includes(s.name) ? '--skip' : reach(s); console.log(`  ${s.name.padEnd(11)} ${w ? 'skip: ' + w : 'run'}`); } process.exit(0); }
await heavyLock('gate'); // one heavy job at a time on this machine (overlaps broke perf and the baselines)
const results = [], T0 = Date.now();
for (const s of STEPS) {
  if ((ONLY && !ONLY.includes(s.name)) || SKIP.includes(s.name)) { results.push({ ...s, skipped: ONLY ? 'not in --only' : '--skip' }); continue; }
  const why = reach(s); if (why) { results.push({ ...s, skipped: why }); console.log(`  ${s.name.padEnd(11)} skipped: ${why}${SINCE ? ' since ' + SINCE : ''}`); continue; }
  const t0 = Date.now(); process.stdout.write(`  ${s.name.padEnd(11)} ${s.what} ... `);
  const once = async () => { if (s.site) return site(); if (s.serve) { const srv = await serve(ROOT); try { return await run(s.name, s.cmd(srv.url)); } finally { srv.close(); } } return run(s.name, s.cmd); };
  // a headless Chrome that ended under the step (memory pressure, or another process) is not a result: run the step once more
  let r = await once(); if (r.code && /Chrome ended during the run|Chrome did not start|chrome did not start|the page crashed/.test(r.tail)) { process.stdout.write('Chrome ended, again ... '); r = await once(); }
  const secs = Math.round((Date.now() - t0) / 1000); results.push({ ...s, ok: r.code === 0, secs });
  console.log(`${r.code === 0 ? 'ok' : 'FAIL'} (${secs} s)`);
  if (r.code !== 0) console.log(r.tail.split('\n').filter(l => /FAIL|Error|error|not ok/.test(l)).slice(-8).map(l => '      ' + l.slice(0, 220)).join('\n') || r.tail.split('\n').slice(-6).map(l => '      ' + l).join('\n'));
}
const ran = results.filter(r => !r.skipped), bad = ran.filter(r => !r.ok), total = Math.round((Date.now() - T0) / 1000);
const mmss = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
console.log(`\n  step        result   time   share\n  ${'-'.repeat(36)}`);
for (const r of results) console.log(`  ${r.name.padEnd(11)} ${(r.skipped ? 'skipped' : r.ok ? 'ok' : 'FAIL').padEnd(8)} ${r.skipped ? '      ' : mmss(r.secs).padStart(6)}  ${r.skipped ? r.skipped : String(Math.round(r.secs * 100 / Math.max(1, total))).padStart(3) + '%'}`);
console.log(`  ${'-'.repeat(36)}\n  ${'total'.padEnd(11)} ${''.padEnd(8)} ${mmss(total).padStart(6)}`);
const full = !ONLY && !SKIP.length && !changed;
if (!bad.length && full) { try { fs.writeFileSync(GREEN, execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() + '\n'); } catch (e) { /* not a repository */ } }
console.log(`\n${bad.length ? 'GATE FAILED' : 'GATE PASSED'}: ${ran.length - bad.length} of ${ran.length} steps passed${results.length > ran.length ? `, ${results.length - ran.length} skipped` : ''}${bad.length ? ': ' + bad.map(r => r.name).join(', ') : ''}. Logs: ${LOGS}`);
if (bad.some(r => r.name === 'baselines')) console.log(`Frames and diffs: ${path.join(LOGS, 'frames')}. A change you want: look at the diffs, then npm run baselines:update (REGRESSION.md).`);
process.exit(bad.length ? 1 : 0);
