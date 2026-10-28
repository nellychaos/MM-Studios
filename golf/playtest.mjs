// Scout Golf headless playthrough (node golf/playtest.mjs): a real browser plays today's daily with the solver through the page's
// own input path, checks the result against an independent replay (the server's api/_lib/replay/golf.js), draws one line with real
// pointer events, does a challenge link round trip, and saves screenshots to /workspace/mm-studios-shots/golf-v2/ (or $SHOTS).
import { serve, launch } from '../tools/mechanics/cdp.mjs';
import path from 'node:path'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SHOTS = process.env.SHOTS || '/workspace/mm-studios-shots/golf-v2'; fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const srv = await serve(root), { page, close } = await launch();
const until = async (expr, ms = 60000) => { for (let t = 0; t < ms; t += 100) { if (await page.eval(expr)) return true; await sleep(100); } return false; };
const shot = n => page.shot(path.join(SHOTS, n + '.png'));
try {
  await page.size(390, 844);
  // 1. the title
  await page.goto(srv.url + '/golf/?fast'); await sleep(1500); await shot('01-title'); ok(await page.eval(`document.body.dataset.screen === 's-title'`), 'title screen shows');
  // 2. the daily, played by the solver through commit() (the same path as a finger)
  await page.eval(`__golf.api.startDaily()`); ok(await until(`document.body.dataset.render === 'ready' && document.body.dataset.hole === '1'`), 'daily starts, the 3D view is ready');
  await sleep(800); await shot('02-daily-hole1-tee');
  for (let h = 1; h <= 3; h++) {
    for (let s = 0; s < 9; s++) {
      if (await page.eval(`document.body.dataset.card === 'on'`)) break;
      await page.eval(`__golf.api.solve()`); if (h === 1 && s === 0) await shot('03-daily-hole1-after-stroke');
    }
    ok(await until(`document.body.dataset.card === 'on'`, 20000), `hole ${h} finished`);
    if (h === 2) await shot('04-hole-card');
    await page.eval(`__golf.api.next()`); if (h < 3) { await until(`document.body.dataset.hole === '${h + 1}'`); await sleep(500); if (h === 2) await shot('05-daily-hole3'); }
  }
  ok(await until(`document.body.dataset.done === '1'`), 'round finished, result shows'); await sleep(1200); await shot('06-result');
  const run = await page.eval(`({ rec: __golf.rec, log: __golf.log, R: { key: __golf.R.key } })`);
  const { replay } = require('../api/_lib/replay/golf.js'), rr = replay(run.rec, run.log);
  ok(rr.matched, 'server replay accepts the round: ' + JSON.stringify(rr).slice(0, 140));
  ok(run.rec.strokes.length === 3 && !run.rec.abandoned, `record: ${run.rec.strokes.join(',')} strokes, total ${run.rec.total} par ${run.rec.par}, putts ${run.rec.puttsTotal}`);
  ok((await page.errors).length === 0, 'no page errors: ' + page.errors.slice(0, 3).join(' | '));
  // 3. the challenge round trip: hole 1 of this round as a link, opened fresh
  const RU = require('./rules.js'), ins = run.log.filter(e => e.hole === 1).map(e => RU.pack(e.a, e.p, e.sx, e.sy, e.ms));
  const hash = RU.challengeHash({ hole: run.rec.holes[0], key: run.rec.key, name: 'Nelson', strokes: run.rec.strokes[0], inputs: ins });
  await page.goto(srv.url + '/golf/?fast&from=link' + hash); await sleep(1200);
  ok(await page.eval(`document.body.dataset.challenge`) === 'verified', 'challenge link opens and the friend line is verified'); await shot('07-challenge-sheet');
  await page.eval(`document.querySelector('[data-go]').click()`); await until(`document.body.dataset.render === 'ready' && document.body.dataset.hole === '1'`); await sleep(900); await shot('08-challenge-ghost');
  for (let s = 0; s < 9 && !(await page.eval(`document.body.dataset.card === 'on'`)); s++) await page.eval(`__golf.api.solve()`);
  const verdict = await page.eval(`document.getElementById('card').textContent`); ok(/beat|Level|wins/.test(verdict), 'challenge verdict: ' + verdict.replace(/\s+/g, ' ').slice(0, 90));
  await shot('09-challenge-verdict');
  // a tampered link is flagged
  const bad = RU.challengeHash({ hole: run.rec.holes[0], key: run.rec.key, name: 'Cheat', strokes: 1, inputs: ins.slice(0, 1) });
  if (run.rec.strokes[0] !== 1) { await page.goto(srv.url + '/golf/?bad' + bad); await sleep(800); ok(await page.eval(`document.body.dataset.challenge`) === 'unverified', 'a link with a false score is flagged'); }
  // 4. a real finger: touch events from the ball toward the cup on hole 1 (practice)
  await page.goto(srv.url + '/golf/?fast&hole=tee-time&day=2026-10-30'); await until(`document.body.dataset.render === 'ready'`); await sleep(700);
  const tp = (type, p) => page.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] });
  // the strike pad: a finger tap low on the ball icon (under the ball = a lob)
  const pad = await page.eval(`(() => { const r = document.querySelector('#pad svg').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .85]; })()`);
  await tp('touchStart', pad); await tp('touchEnd'); await sleep(200);
  const strike = await page.eval(`__golf.pad.get()`); ok(strike.sy > 3, 'a tap under the ball on the strike pad sets a lob: ' + strike.name);
  const b0 = await page.eval(`(() => { const V = __golf.view, b = __golf.ball; return V.toScreen(b[0], b[1]); })()`);
  await tp('touchStart', b0); for (let i = 1; i <= 10; i++) { await tp('touchMove', [b0[0] + i * 1.5, b0[1] - i * 17]); await sleep(40); }
  await shot('10-swipe-preview'); ok(await page.eval(`!!__golf.live`), 'the swipe shows a live preview'); await tp('touchEnd');
  ok(await until(`__golf.inputs.length === 1 && !__golf.busy`, 15000), 'a real touch swipe plays a stroke');
  const lg = await page.eval(`__golf.log[0]`); ok(lg && lg.sy > 3 && lg.p > 300, 'the stroke log has the strike point and power: ' + JSON.stringify(lg));
  await shot('11-after-touch-stroke');
  const au = await page.eval(`GolfAudio.state()`); ok(au.music && au.amb && au.loaded >= 5, 'audio after a tap: ' + JSON.stringify(au));
  // 5. skies and holes, mobile and desktop
  const views = [['12-midday-wind-moat', 'the-moat', '2026-10-28'], ['13-golden-island', 'island-green', '2026-11-01'], ['14-rain-copse', 'the-copse', '2026-11-11'], ['15-fog-switchback', 'switchback', '2026-11-13'], ['16-dawn-sand', 'sand-alley', '2026-10-27'], ['17-overcast-final', 'grand-final', '2026-11-06']];
  for (const [n, h, d] of views) { await page.goto(`${srv.url}/golf/?hole=${h}&day=${d}`); await until(`document.body.dataset.render === 'ready'`); await sleep(1200); await shot(n); }
  await page.size(1280, 800); await page.goto(`${srv.url}/golf/?hole=hill-climb&day=2026-10-30`); await until(`document.body.dataset.render === 'ready'`); await sleep(1200); await shot('18-desktop-hill');
  await page.goto(srv.url + '/golf/'); await sleep(1200); await shot('19-desktop-title');
  const calls = await page.eval(`0`); ok(page.errors.length === 0, 'no page errors at the end: ' + page.errors.slice(0, 3).join(' | '));
} catch (e) { fail++; console.log('  FAIL ' + e.message); } finally { close(); srv.close(); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
