// node tools/names-check.js [--src <folder> ...]: checks the MM Studios names list (NAMES.md) against Nelson's rule
// (2026-10-21): every name unique, funny and not repetitive, across all the games (Smash, Sixes and Swing).
// FAIL: two names that are the same, or that share a word (a brand may repeat on its own products).
// WARN: a pun stem (bun, hop, warren...) used by more than MAX_STEM names, and a name the source files do not contain.
// Smash's opponents and racquets are also compared with smash/config.js, and Swing's courses and holes with golf-v3, so the list cannot
// drift from the games.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MAX_STEM = 2;
const STEMS = ['bun', 'hop', 'hare', 'rabbit', 'carrot', 'warren', 'burrow', 'nibbl', 'grass', 'paw', 'whisk', 'ear', 'fluff', 'snout', 'graz', 'lettuce', 'clover', 'thump'];
const IGNORE = new Set(['mp', 'pro', 'de', 'ms', 'ab', 'red', 'white', 'the', 'and', 'of']); // model codes, particles and colours
const SHARE_OK = new Set(['fir', 'dogwood', 'flowering', 'tea', 'beach']); // v11: 'Pebble Beach' is the real course's name (it shares beach with Saltmarsh's Raised Beach)
// official Augusta hole names (Nelson 2026-12-01 and 12-02): 'Chinese Fir' shares fir with the shipped Fir Corner;
// the front nine's Pink Dogwood (White Dogwood), Flowering Peach and Flowering Crab Apple, and Tea Olive (The Vicarage Tea Interval) are the club's own names
const nine = n => n.replace(/\s*·\s*(Front|Back) 9$/i, ''); // v10c: 'Augusta National · Front 9' and '· Back 9' are two nines of one course, one name

const args = process.argv.slice(2), src = [path.join(ROOT, 'smash'), path.join(ROOT, 'sixes'), path.join(ROOT, 'golf-v3')];
for (let i = 0; i < args.length; i++) if (args[i] === '--src') src.push(path.resolve(args[++i]));

// the tables in NAMES.md: | Name | What | Game | Brand |
const rows = fs.readFileSync(path.join(ROOT, 'NAMES.md'), 'utf8').split('\n')
  .filter(l => /^\|/.test(l) && !/^\|\s*(Name|---)/.test(l))
  .map(l => l.split('|').slice(1, -1).map(c => c.trim().replace(/`/g, '')))
  .filter(c => c.length >= 4 && c[0]).map(([name, what, game, brand]) => ({ name, what, game, brand: brand || '' }));

let fails = 0, warns = 0;
const fail = m => { fails++; console.log('FAIL ' + m); }, warn = m => { warns++; console.log('WARN ' + m); }, pass = m => console.log('PASS ' + m);
const words = n => nine(n).toLowerCase().split(/[\s-]+/).filter(w => w && !/^\d+$/.test(w) && !IGNORE.has(w));

// 1. no two names the same
const seen = new Map(); rows.forEach(r => { const k = r.name.toLowerCase(); seen.set(k, (seen.get(k) || []).concat(r)); });
const same = [...seen.values()].filter(v => v.length > 1);
same.forEach(v => fail(`"${v[0].name}" is used ${v.length} times: ${v.map(r => r.game + ' ' + r.what).join(', ')}`));
if (!same.length) pass(`${rows.length} names, no two the same`);

// 2. no word shared by two names (a brand word may repeat across that brand's own products)
const byWord = new Map();
rows.forEach(r => new Set(words(r.name)).forEach(w => byWord.set(w, (byWord.get(w) || []).concat(r))));
let shared = 0;
for (const [w, rs] of byWord) {
  const names = [...new Set(rs.map(r => nine(r.name)))]; if (names.length < 2) continue;
  if (rs.every(r => r.brand && r.brand.toLowerCase() === w) && new Set(rs.map(r => r.brand.toLowerCase())).size === 1) continue;
  if (SHARE_OK.has(w)) continue; // a documented official-name clash (Augusta's own hole names)
  shared++; fail(`the word "${w}" is in ${names.length} names: ${names.join(', ')}`);
}
if (!shared) pass('no word is shared by two names');

// 3. pun stems: the same joke more than MAX_STEM times reads as repetitive
for (const s of STEMS) {
  const hits = [...new Set(rows.filter(r => r.name.toLowerCase().includes(s)).map(r => r.name))];
  if (hits.length > MAX_STEM) warn(`the pun "${s}" is in ${hits.length} names: ${hits.join(', ')}`);
}

// 4. the Smash list matches smash/config.js exactly (opponents and racquets)
try {
  const C = require(path.join(ROOT, 'smash/config.js'));
  const want = [...Object.values(C.opponents).filter(o => !o.machine).map(o => o.name), ...Object.values(C.racquets).map(r => r.name)].sort();
  const have = rows.filter(r => r.game === 'Smash' && /^(opponent|racquet)$/i.test(r.what)).map(r => r.name).sort();
  const miss = want.filter(n => !have.includes(n)), extra = have.filter(n => !want.includes(n));
  miss.forEach(n => fail(`smash/config.js has "${n}", NAMES.md does not`)); extra.forEach(n => fail(`NAMES.md has "${n}", smash/config.js does not`));
  if (!miss.length && !extra.length) pass(`the Smash opponents and racquets match smash/config.js (${want.length})`);
} catch (e) { warn('could not read smash/config.js: ' + e.message); }

// 5. the Swing list matches golf-v3 exactly: its courses (ui/ui.js) and its holes (holes.js). Swing has no player or event names
try {
  const HO = require(path.join(ROOT, 'golf-v3/holes.js')), ui = fs.readFileSync(path.join(ROOT, 'golf-v3/ui/ui.js'), 'utf8');
  const courses = [...ui.matchAll(/\{ id: '(\w+)', name: '([^']+)', sub: /g)].map(m => m[2]);
  const want = [...courses, ...HO.SPECS.map(s => s.name)].sort(), have = rows.filter(r => r.game === 'Swing').map(r => r.name).sort();
  const miss = want.filter(n => !have.includes(n)), extra = have.filter(n => !want.includes(n));
  miss.forEach(n => fail(`golf-v3 has "${n}", NAMES.md does not`)); extra.forEach(n => fail(`NAMES.md has "${n}", golf-v3 does not`));
  if (!courses.length) fail('no Swing courses found in golf-v3/ui/ui.js (the list format changed?)');
  else if (!miss.length && !extra.length) pass(`the Swing courses and holes match golf-v3 (${courses.length} courses, ${HO.SPECS.length} holes)`);
} catch (e) { warn('could not read golf-v3: ' + e.message); }

// 6. every listed name still exists in a game's source files (catches names that were renamed in the game)
const text = []; const walk = d => { if (!fs.existsSync(d)) return; for (const f of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, f.name); if (f.isDirectory()) { if (!/^(node_modules|assets|\.git|vendor|art)$/.test(f.name)) walk(p); }
  else if (/\.(js|json|html)$/.test(f.name) && !/bundle/.test(f.name) && fs.statSync(p).size < 2e6) text.push(fs.readFileSync(p, 'utf8').toLowerCase()); } };
src.forEach(walk); const all = text.join('\n');
const found = r => [r.name, r.name.replace(/ /g, ''), r.brand].filter(Boolean).some(s => all.includes(s.toLowerCase())); // kit code keeps the brand and the model apart
const gone = rows.filter(r => !found(r));
gone.forEach(r => warn(`"${r.name}" (${r.game} ${r.what}) is not in the source files searched${r.what.includes('pending') ? ' (a rename that has not landed yet)' : ''}`));
if (!gone.length) pass('every name is in the source files');

console.log(`\n${fails} to fix, ${warns} warnings (searched: ${src.filter(fs.existsSync).map(p => path.relative(ROOT, p) || '.').join(', ')})`);
process.exitCode = fails ? 1 : 0;
