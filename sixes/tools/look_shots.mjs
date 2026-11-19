#!/usr/bin/env node
// Look frames for every Sixes ground (the quality pass, 2026-11-19): for each venue, at phone size (375x812, touch) and desktop size
// (1280x800), moments of a seeded free-play innings: `bat` (the ball in flight, the batting camera), `pitch` (5 frames after the bounce: the dust; only on --moment), `hit` (45 frames after the
// first shot that goes for four or six: the read camera follows the ball over the outfield to the rope) and `wide` (the broadcast camera
// at the release). The clock is fixed and Math.random is seeded (tools/regress/clock.mjs), so the same code gives the same frame, and a
// before and an after can sit side by side. Takes ~/.mms-heavy.lock (one headless Chrome at a time on this machine).
//   node sixes/tools/look_shots.mjs --out <dir>                    every venue, both sizes
//   --venue english,aussie   --only phone|desktop   --moment bat,hit,wide   --root <folder> (serve another checkout, e.g. a git archive)
//   --q low|med|high   (Settings > Stadium detail; default: the device's own)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage, sleep } from '../../tools/smoke.mjs';
import { serve } from '../../tools/mechanics/cdp.mjs';
import { clock } from '../../tools/regress/clock.mjs';
import { heavyLock } from '../../tools/regress/lock.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const ROOT = path.resolve(opt('root') || path.resolve(HERE, '../..')), OUT = path.resolve(opt('out') || 'look-frames');
const VENUES = (opt('venue') || 'nets,subcontinent,english,aussie,village,bridgetown,wellington,capetown,dharamsala').split(',');
const ONLY = opt('only'), MOMENTS = (opt('moment') || 'bat,hit,wide').split(','), QUAL = opt('q');
const SIZES = {
  phone: { width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' },
  desktop: { width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 }
};
const rigsSame = `for (const R of window.__rigs || []) { R.ph = 0; R.blinkT = 2; }`;
const S = `const G = window.__G, S = () => G.S;`;
const start = (venue, camera) => `window.__rn.seed(1); window.__scoutMenu.startGame(${JSON.stringify({ mode: 'free', venue, attack: ['quick'], tier: 'advanced', camera })}); ${rigsSame}`;
const MOMENT = {
  bat: { camera: 'behind', set: `${S} const n = window.__rn.until(() => S().phase === 'flight', 1200); if (n < 0) throw new Error('no release'); window.__rn.step(12); return 'flight';` },
  pitch: { camera: 'behind', set: `${S} const n = window.__rn.until(() => S().ball && S().ball.bounced, 1200); if (n < 0) throw new Error('no bounce'); window.__rn.step(5); return 'just after the bounce';` },
  wide: { camera: 'broadcast', set: `${S} const n = window.__rn.until(() => S().phase === 'flight', 1200); if (n < 0) throw new Error('no release'); window.__rn.step(4); return 'release';` },
  hit: { camera: 'behind', set: `${S} for (let b = 0; b < 40; b++) { if (window.__rn.until(() => S().phase === 'done', 2400, 50) < 0) throw new Error('stuck');
      if (S().result && S().result.runs >= 4) { window.__hitBall = b; break; } window.__rn.step(10, 50); window.__newBall(); }
    if (window.__hitBall == null) throw new Error('no four or six');
    window.__rn.seed(1); window.__scoutMenu.startGame(${JSON.stringify({ mode: 'free', venue: '@V', attack: ['quick'], tier: 'advanced', camera: 'behind' })});
    return 'ball ' + (window.__hitBall + 1);`, again: `${S} for (let b = 0; b < window.__hitBall; b++) { if (window.__rn.until(() => S().phase === 'done', 2400, 50) < 0) throw new Error('stuck'); window.__rn.step(10, 50); window.__newBall(); }
    if (window.__rn.until(() => S().hit, 2400, 50) < 0) throw new Error('no hit'); window.__rn.step(45); return 'ball ' + (window.__hitBall + 1) + ' to the rope';` }
};

async function load(cdp, srv, size) {
  const P = await openPage(cdp, SIZES[size]);
  await P.send('Page.addScriptToEvaluateOnNewDocument', { source: clock() + `;try { localStorage.setItem('ss_help', 'seen'); localStorage.setItem('ss_tut_prompt', '1'); localStorage.setItem('ss.tut', '1');${QUAL ? ` localStorage.setItem('ss_quality', '${QUAL}');` : ''} } catch (e) {}` });
  P.inflight = 0; cdp.on('Network.requestWillBeSent', () => { P.inflight++; }, P.s); for (const ev of ['Network.loadingFinished', 'Network.loadingFailed']) cdp.on(ev, () => { P.inflight = Math.max(0, P.inflight - 1); }, P.s);
  cdp.on('Fetch.requestPaused', p => P.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {}), P.s);
  await P.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  await P.goto(srv.url + '/sixes/prototype/index.html?demo');
  const ready = 'window.__G && window.__G.S && window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady()', t0 = Date.now();
  for (;;) { if (await P.ev(`!!(${ready})`).catch(() => false)) break; if (Date.now() - t0 > 120000) throw new Error(`${size} did not load`); await P.ev('window.__rn.step(1, 0)').catch(() => {}); await sleep(25); }
  await P.ev('document.fonts.ready.then(() => true)');
  await P.ev(`window.__rnIntervals.filter(t => /newBall/.test(t.src)).map(t => (clearInterval(t.id), t.id)).length`);
  return P;
}
async function settle(P) {
  const t0 = Date.now(); while (!await P.ev('!!window.__sceneReady()').catch(() => false)) { if (Date.now() - t0 > 60000) throw new Error('the ground never came up'); await P.ev('window.__rn.step(1, 0)'); await sleep(50); }
  for (let quiet = 0, t1 = Date.now(); quiet < 4 && Date.now() - t1 < 30000; ) { await P.ev('window.__rn.step(1, 0)'); await sleep(100); quiet = P.inflight ? 0 : quiet + 1; }
  await P.ev(rigsSame); await P.ev('window.__rn.step(120, 0)');
}
async function shot(P, file) {
  for (let i = 0; i < 6; i++) { await P.ev('window.__rn.step(1, 0)'); await P.ev('window.__rn.paint ? window.__rn.paint() : 0'); await sleep(60); }
  const { data } = await P.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
}

const release = await heavyLock('sixes look frames');
const srv = await serve(ROOT);
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
try {
  for (const size of Object.keys(SIZES)) { if (ONLY && ONLY !== size) continue;
    for (const v of VENUES) for (const m of MOMENTS) {
      const name = `${v}-${size}-${m}`, M = MOMENT[m]; let L;
      try { L = await launch(); const P = await load(L.cdp, srv, size);
        await P.ev(`(() => { ${start(v, M.camera)} })()`); await settle(P);
        let note = await P.ev(`(() => { ${M.set.replace("'@V'", JSON.stringify(v)).replace('"@V"', JSON.stringify(v))} })()`, 180000);
        if (M.again) { await settle(P); note = await P.ev(`(() => { ${M.again} })()`, 180000); }
        await shot(P, path.join(OUT, name + '.jpg'));
        const info = await P.ev(`(() => { const i = window.__r3info(); return i.calls + ' calls, ' + i.tris + ' tris'; })()`).catch(() => '?');
        const errs = P.errors.filter(e => !/\/api\/v1|favicon|ERR_BLOCKED_BY_CLIENT|fonts\.googleapis/.test(e));
        console.log(`ok    ${name}  ${note}; ${info}${errs.length ? '; ERRORS ' + errs.slice(0, 2).join(' | ') : ''}`); if (errs.length) fails++;
      } catch (e) { fails++; console.log(`FAIL  ${name}  ${e.message}`); }
      finally { if (L) { L.cdp.close(); L.kill(); } }
    } }
} finally { srv.close(); release(); }
console.log(`\n${fails ? fails + ' failed' : 'all done'}; frames in ${OUT}`); process.exit(fails ? 1 : 0);
