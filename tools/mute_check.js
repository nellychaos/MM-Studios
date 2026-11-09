// node tools/mute_check.js: every headless Chrome the tests and tools start takes its flags from tools/chrome.cjs, so it runs with
// --mute-audio --disable-audio-output and no test plays sound (Nelson, 2026-11-09). Fails on a "--headless" flag written anywhere else, and on a
// puppeteer or playwright launch without the MUTE flags. In npm test.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const { HEADLESS, MUTE } = require('./chrome.cjs');
const ROOT = path.resolve(__dirname, '..');
const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0')
  .filter(f => /\.(mjs|cjs|js)$/.test(f) && !/\.bundle\.js$|(^|\/)node_modules\//.test(f) && f !== 'tools/chrome.cjs' && f !== 'tools/mute_check.js');
const bad = [];
for (const f of ['--mute-audio', '--disable-audio-output']) if (!HEADLESS.includes(f) || !MUTE.includes(f)) bad.push(`tools/chrome.cjs: ${f} is not in HEADLESS and MUTE`);
for (const f of files) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (/["'`]--headless/.test(src)) bad.push(`${f}: writes its own --headless flag (use ...HEADLESS from tools/chrome.cjs)`);
  for (const m of src.matchAll(/(puppeteer|chromium)\.launch\(/g)) if (!/\.MUTE\b|--mute-audio/.test(src.slice(m.index, m.index + 600))) bad.push(`${f}: a ${m[1]} launch without MUTE (args: [...require('<path>/tools/chrome.cjs').MUTE, ...])`);
}
for (const b of bad) console.log('FAIL ' + b);
console.log(`${bad.length ? 'FAILED' : 'ok'}: mute check, ${files.length} files (every test Chrome runs with --mute-audio)`);
process.exit(bad.length ? 1 : 0);
