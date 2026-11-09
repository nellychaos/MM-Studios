#!/usr/bin/env node
// The nightly run (REGRESSION.md): the long checks that do not fit the deploy gate. Node only, no browser. About an hour.
//   - the physics fuzz in full mode, with the date as its seed, so each night plays new random points and balls
//   - the difficulty harness with its full samples (tools/difficulty/run.js --no-doc: the tables, DIFFICULTY.md untouched) and the
//     difficulty curves locked at a bigger sample (check.js --k 2)
//   - the full Smash, Sixes and Scout Swing suites: smash/test.js; golf-v3/test.js with the solver; Sixes test.js, placement.test.mjs, the nets tutorial test, the shot execution
//     table (qa_exec.js), the field settings (field.qa.cjs), running between the wickets (qa_running.cjs), overthrows (overthrow.qa.cjs)
// It writes summary.md (one line for each step, the failures, and how to replay a fuzz case) and a log for each step.
//   npm run nightly                        into ~/MM Studios/nightly/<date>/
//   npm run nightly -- --out <dir> --seed <n> --skip difficulty,fuzz
// Exit 1 when a step fails.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { heavyLock } from './lock.mjs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const DAY = new Date().toISOString().slice(0, 10), SEED = opt('seed') || DAY.replace(/-/g, ''), SKIP = (opt('skip') || '').split(',');
const OUT = path.resolve(opt('out') || path.join(os.homedir(), 'MM Studios/nightly', DAY)); fs.mkdirSync(OUT, { recursive: true });
const SX = 'sixes/prototype', NOWARN = '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON';
const STEPS = [
  { name: 'fuzz', what: `the physics fuzz, full mode, seed ${SEED}`, cmd: ['node', 'tools/regress/fuzz.mjs', '--full', '--seed', SEED] },
  { name: 'difficulty', what: 'the difficulty harness, full samples (the tables in difficulty.md)', cmd: ['node', 'tools/difficulty/run.js', '--no-doc', '--json', path.join(OUT, 'difficulty.json')], stdout: 'difficulty.md' },
  { name: 'curves', what: 'the difficulty curves at a bigger sample (check.js --k 2)', cmd: ['node', 'tools/difficulty/check.js', '--k', '2'] },
  { name: 'smash', what: 'Smash test.js', cmd: ['node', 'smash/test.js'] },
  { name: 'sixes', what: 'Sixes test.js', cmd: ['node', 'test.js'], cwd: SX },
  { name: 'placement', what: 'Sixes placement.test.mjs (the cast rules)', cmd: ['node', NOWARN, 'placement.test.mjs'], cwd: SX },
  { name: 'tutorial', what: 'Sixes nets tutorial test', cmd: ['node', NOWARN, 'src/tutorial.test.js'], cwd: SX },
  { name: 'shots', what: 'Sixes shot execution (qa_exec.js)', cmd: ['node', 'qa_exec.js'], cwd: SX },
  { name: 'field', what: 'Sixes field settings (field.qa.cjs)', cmd: ['node', 'field.qa.cjs'], cwd: SX },
  { name: 'running', what: 'Sixes running between the wickets (qa_running.cjs)', cmd: ['node', 'qa_running.cjs'], cwd: SX },
  { name: 'overthrows', what: 'Sixes overthrows and backing up (overthrow.qa.cjs)', cmd: ['node', 'overthrow.qa.cjs'], cwd: SX },
  { name: 'swing', what: 'Scout Swing full suite with the solver par and birdie checks (golf-v3/test.js, 12-15 minutes)', cmd: ['node', 'golf-v3/test.js'] }
];

const run = s => new Promise(res => {
  const log = fs.createWriteStream(path.join(OUT, s.name + '.log')), side = s.stdout ? fs.createWriteStream(path.join(OUT, s.stdout)) : null;
  const p = spawn(s.cmd[0], s.cmd.slice(1), { cwd: path.join(ROOT, s.cwd || '') });
  let tail = ''; p.stdout.on('data', d => { (side || log).write(d); if (!side) tail = (tail + d).slice(-20000); }); p.stderr.on('data', d => { log.write(d); tail = (tail + d).slice(-20000); });
  p.on('close', code => { log.end(); if (side) side.end(); res({ code, tail }); });
});

await heavyLock('nightly'); // one heavy job at a time on this machine
const lines = [`# Nightly ${DAY}`, '', `Checkout ${ROOT}, commit ${(await new Promise(r => { const p = spawn('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT }); let o = ''; p.stdout.on('data', d => { o += d; }); p.on('close', () => r(o.trim())); }))}. Logs in this folder.`, '', '| Step | Result | Time | What |', '|---|---|---|---|'];
const notes = []; let fails = 0;
for (const s of STEPS) {
  if (SKIP.includes(s.name)) { lines.push(`| ${s.name} | skipped | | ${s.what} |`); continue; }
  const t0 = Date.now(); process.stdout.write(`  ${s.name.padEnd(11)} ${s.what} ... `);
  const r = await run(s), secs = Math.round((Date.now() - t0) / 1000), ok = r.code === 0; if (!ok) fails++;
  console.log(`${ok ? 'ok' : 'FAIL'} (${secs} s)`); lines.push(`| ${s.name} | ${ok ? 'ok' : 'FAIL'} | ${secs} s | ${s.what} |`);
  const bad = r.tail.split('\n').filter(l => /^FAIL|FAIL |failed|Error/.test(l)).slice(0, 12);
  if (!ok) notes.push(`## ${s.name}`, '', ...(bad.length ? bad : r.tail.trim().split('\n').slice(-6)).map(l => '    ' + l.slice(0, 300)), '');
  if (s.name === 'fuzz') notes.push('## fuzz summary', '', ...r.tail.split('\n').filter(l => /^(ok|FAIL) +(smash|sixes|swing):|^      /.test(l)).map(l => '    ' + l.trim().slice(0, 400)), '', `Replay a case: \`node tools/regress/fuzz.mjs --replay <id>\`. Run this night again: \`node tools/regress/fuzz.mjs --full --seed ${SEED}\`.`, '');
}
lines.push('', fails ? `**${fails} step${fails > 1 ? 's' : ''} failed.**` : '**All steps passed.**', '', ...notes);
fs.writeFileSync(path.join(OUT, 'summary.md'), lines.join('\n') + '\n');
console.log(`\n${fails ? 'NIGHTLY FAILED' : 'NIGHTLY PASSED'}: ${path.join(OUT, 'summary.md')}`); process.exit(fails ? 1 : 0);
