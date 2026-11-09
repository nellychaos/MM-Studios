// node tools/difficulty/check.js: locks the difficulty curves of DIFFICULTY.md. Each curve is measured on the real sims with a quick
// sample of bot players and must sit on the right side of its target (with the curve's slack for the small sample). A tuning change
// that breaks a curve fails here, and so fails npm test. node tools/difficulty/run.js measures them with the full samples.
// Options: --only SM1,SX3 (some curves), --k 2 (bigger samples), --quick (leave out the heavy curves, curves.js: npm test runs this;
// the gate's curves step runs them all when a Smash, Sixes or difficulty file changed, and the nightly runs them at --k 2).
const { CURVES, passes } = require('./curves.js');
const argv = process.argv.slice(2), opt = (name, d) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : d; };
const only = opt('only', null), k = +opt('k', 1), quick = argv.includes('--quick'), t0 = Date.now();
let fail = 0;
// the full report must at least parse (a broken run.js once sat unseen: nothing in npm test runs it)
try { new Function(require('fs').readFileSync(require('path').join(__dirname, 'run.js'), 'utf8').replace(/^#!.*\n/, '')); console.log('PASS run.js parses'); } catch (e) { fail++; console.log('FAIL run.js does not parse: ' + e.message); }
for (const c of CURVES) {
  if ((only && !only.split(',').includes(c.id)) || (quick && c.heavy && !only)) continue;
  const t = Date.now(), v = c.measure(k), ok = passes(c, v, c.slack);
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${c.id} ${c.text}: ${Math.round(v * 100) / 100} (${c.unit}; target ${c.op} ${c.target}) ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
console.log(`\ndifficulty curves${quick ? ' (quick: the heavy curves run in the gate\'s curves step and the nightly)' : ''}: ${fail ? fail + ' failed' : 'all passed'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exitCode = fail ? 1 : 0;
