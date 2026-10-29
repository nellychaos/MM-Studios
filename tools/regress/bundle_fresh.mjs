#!/usr/bin/env node
// The Sixes bundles in the repo are clean builds of their source (Nelson saw a stale minified Sixes: a text merge of
// sixes/prototype/app3d.bundle.js kept code from an older src/). Builds each bundle from sixes/prototype/src with the options of
// sixes/prototype/build.sh into a temp dir and compares the bytes with the committed file.
//   node tools/regress/bundle_fresh.mjs [--root <checkout>]     exit 1 when a bundle differs, with the command that rebuilds it
// esbuild comes from the repo's node_modules (devDependency), NODE_PATH, or ~/MM Studios/buildtools.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2), ri = argv.indexOf('--root');
const ROOT = path.resolve(ri >= 0 ? argv[ri + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), P = path.join(ROOT, 'sixes/prototype');
const BUNDLES = [ // the bundles the game page loads, with build.sh's options
  { out: 'app3d.bundle.js', entry: 'src/app3d.js', args: ['--format=iife', '--minify'] },
  { out: 'assets/audio.bundle.js', entry: 'src/audio.js', args: ['--format=iife', '--global-name=ScoutAudio'] }
];
const bin = [path.join(ROOT, 'node_modules/.bin/esbuild'), ...(process.env.NODE_PATH || '').split(':').filter(Boolean).map(d => path.join(d, '.bin/esbuild')),
  path.join(os.homedir(), 'MM Studios/buildtools/node_modules/.bin/esbuild')].find(f => fs.existsSync(f));
if (!bin) { console.log('FAIL  esbuild not found (npm ci in the repo, or NODE_PATH to a node_modules with esbuild@0.24.2)'); process.exit(1); }
const ver = execFileSync(bin, ['--version']).toString().trim(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mms-bundle-'));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 12);
let fails = 0;
try {
  for (const b of BUNDLES) {
    const fresh = path.join(tmp, path.basename(b.out)), have = path.join(P, b.out);
    try { execFileSync(bin, [b.entry, '--bundle', '--define:process.env.ARMDBG=undefined', ...b.args, `--outfile=${fresh}`, '--log-level=error', '--log-limit=3'],
      { cwd: P, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, NODE_PATH: path.dirname(path.dirname(bin)) } }); } // three resolves next to esbuild
    catch (e) { fails++; console.log(`FAIL  sixes/prototype/${b.out}: the source does not build (above)`); continue; }
    const ok = fs.existsSync(have) && sha(have) === sha(fresh); if (!ok) fails++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  sixes/prototype/${b.out} is a clean build of ${b.entry} (esbuild ${ver})${ok ? '' : `: committed ${fs.existsSync(have) ? sha(have) : 'missing'}, fresh build ${sha(fresh)}. Rebuild: cd sixes/prototype && NODE_PATH=... sh build.sh (or the esbuild line for ${b.out})`}`);
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(fails ? 1 : 0);
