#!/usr/bin/env node
// Content-hash names for Scout's clip and model files in a site build (tools/build_site.sh runs it, in both modes), so they can be
// cached for a year (vercel.json): a changed file always gets a new name, so a player never gets new code with an old clip.
//   node tools/stamp_assets.mjs <site folder>
// For each game, every .glb and scout_anims.json in <game>/assets/scout/ is copied to <name>.<10 hex of its sha256>.<ext>
// (scout_clips.mo.glb -> scout_clips.mo.3f2a9c1d0e.glb), and the game's pages and scripts (<game>/*.html, <game>/*.js) are pointed
// at the new names. Only a name inside a string is changed: it must follow a quote or "assets/scout/" and end the string, so
// comments and other folders (assets/models/scout.glb) stay as they are. The unstamped files stay too (an old page still open
// during a deploy can finish loading). The build fails when a stamped file is named nowhere, or when a page still names an old one.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] || ''), GAMES = ['smash', 'sixes', 'swing'];
if (!process.argv[2] || !fs.existsSync(OUT)) { console.error('usage: node tools/stamp_assets.mjs <site folder>'); process.exit(1); }
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const stamped = (name, hash) => { const i = name.lastIndexOf('.'); return name.slice(0, i) + '.' + hash + name.slice(i); };
let fails = 0; const report = [];
for (const game of GAMES) {
  const dir = path.join(OUT, game, 'assets/scout'); if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir).filter(f => /\.glb$/.test(f) || f === 'scout_anims.json').filter(f => !/\.[0-9a-f]{10}\.(glb|json)$/.test(f));
  const map = {};
  for (const f of files) { const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex').slice(0, 10); map[f] = stamped(f, h); fs.copyFileSync(path.join(dir, f), path.join(dir, map[f])); }
  const code = fs.readdirSync(path.join(OUT, game)).filter(f => /\.(html|js)$/.test(f)).map(f => path.join(OUT, game, f)), hits = Object.fromEntries(files.map(f => [f, 0]));
  for (const file of code) {
    let s = fs.readFileSync(file, 'utf8'), changed = false;
    for (const f of files) {
      const re = new RegExp(`(['"\`]|['"\`]assets/scout/)${esc(f)}(?=['"\`])`, 'g');
      s = s.replace(re, (m, pre) => { hits[f]++; changed = true; return pre + map[f]; });
    }
    if (changed) fs.writeFileSync(file, s);
  }
  for (const f of files) {
    if (!hits[f]) { fails++; console.log(`FAIL ${game}/assets/scout/${f}: no page or script names it (a name built at run time cannot be stamped)`); }
    for (const file of code) if (new RegExp(`['"\`/]${esc(f)}['"\`]`).test(fs.readFileSync(file, 'utf8'))) { fails++; console.log(`FAIL ${path.relative(OUT, file)} still names ${f}`); }
  }
  report.push(`${game}: ${files.map(f => `${map[f].replace(/^scout_?/, '')} (${hits[f]})`).join(', ')}`);
}
if (fails) process.exit(1);
console.log('stamped ' + report.join('; '));
