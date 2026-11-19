#!/usr/bin/env node
// Venue frames for the look and feel pass (smash-polish, 2026-11-19): every Smash court at phone (375x812, touch, quality tier phone)
// and desktop (1280x800) size, in a throwaway headless Chrome (tools/smoke.mjs launch), served from this checkout on a free port.
// Per court: 'play' = the game camera in a bot rally (?demo), 'low' = a low camera at the near baseline corner (the surface, the net,
// the stands and the crowd), 'serve' = the first serve of a point. Takes ~/.mms-heavy.lock for the run.
//   node smash/tools/venue_shots.mjs --out <dir> [--only phone|desktop] [--courts grass,clay] [--q phone|laptop|desktop] [--root <tree>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage, sleep } from '../../tools/smoke.mjs';
import { serve } from '../../tools/mechanics/cdp.mjs';
import { heavyLock } from '../../tools/regress/lock.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const OUT = opt('out') || fs.mkdtempSync('/tmp/venue-shots-'), ONLY = opt('only');
const COURTS = (opt('courts') || 'grass,hard,clay,nyc,carpet,montecarlo,tokyo').split(',');
const SIZES = { phone: { width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36' },
  desktop: { width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 } };
fs.mkdirSync(OUT, { recursive: true });
const release = await heavyLock('venue-shots');
const srv = await serve(opt('root') ? path.resolve(opt('root')) : ROOT), base = srv.url; // --root: serve another tree (a git archive of the before)
const { cdp, kill } = await launch(), report = [];
try {
  for (const [size, prof] of Object.entries(SIZES)) {
    if (ONLY && ONLY !== size) continue;
    const P = await openPage(cdp, prof);
    const ev = async (expr, ms = 60000) => { const r = await P.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: ms }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
    const shot = async name => { const { data } = await P.send('Page.captureScreenshot', { format: 'jpeg', quality: 86 }); const f = path.join(OUT, `${name}_${size}.jpg`); fs.writeFileSync(f, Buffer.from(data, 'base64')); return f; };
    const q = opt('q') ? '&q=' + opt('q') : '';
    for (const court of COURTS) {
      await P.send('Page.navigate', { url: base + '/smash/index.html?demo' + q });
      await ev(`(async () => { for (let i = 0; i < 400 && !(window.__smash && window.SmashR3 && window.SmashR3.ready); i++) await new Promise(r => setTimeout(r, 100)); return !!(window.SmashR3 && window.SmashR3.ready); })()`);
      await ev(`(() => { const G = window.__smash; G.demo = true; document.querySelectorAll('.mms-sheet, #menu').forEach(e => e.style && (e.style.display = 'none')); G.api.startMatch({ mode: 'match', surface: ${JSON.stringify(court)}, format: 'set' }); return true; })()`).catch(async () =>
        ev(`(() => { const G = window.__smash; G.demo = true; G.api.startMatch({ mode: 'match', surface: ${JSON.stringify(court)}, format: 'set' }); return true; })()`));
      await sleep(2500); await shot(`${court}_serve`);
      await sleep(4500); await shot(`${court}_play`);
      const st = await ev(`(() => { const s = window.SmashR3.stats(); return { calls: s.calls, tris: s.tris, venue: s.venue }; })()`);
      // a low camera at the near baseline corner, looking across the court to the far stand
      await ev(`(() => { window.SmashR3.camHook = cam => { cam.position.set(-7.2, 1.25, 13.6); cam.up.set(0, 1, 0); cam.fov = ${prof.mobile ? 70 : 52}; cam.updateProjectionMatrix(); cam.lookAt(1.5, 0.6, -2); }; return true; })()`);
      await sleep(700); await shot(`${court}_low`);
      await ev(`(() => { window.SmashR3.camHook = null; return true; })()`);
      report.push({ size, court, ...st, errors: P.errors.slice(0, 3) }); P.errors.length = 0;
    }
  }
} finally { kill(); srv.close(); release(); }
console.log(JSON.stringify(report, null, 1));
console.log('frames in ' + OUT);
setTimeout(() => process.exit(0), 50);
