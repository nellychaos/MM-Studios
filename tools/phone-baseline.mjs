#!/usr/bin/env node
// Baseline for the phone-test overlay (core/perf-overlay.js): each game with ?perf=1 in headless Chrome at phone size (375x812,
// touch, CPU 4x slower), the game's own bot playing, a touch every 900 ms, then the scripted swipe drill, then the overlay's own
// plain-text report. The numbers to compare a real phone with go into ~/MM Studios/docs/phone-test.md.
//
//   node tools/phone-baseline.mjs                         both games, 150 s of play each, served from this repo
//   node tools/phone-baseline.mjs --game sixes --seconds 60
//   node tools/phone-baseline.mjs --url https://mmstudios.games
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage, sleep } from './smoke.mjs';
import { serve } from './mechanics/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const SECS = +opt('seconds', 150), ONLY = opt('game', null), URL0 = opt('url', null);
const PHONE = { width: 375, height: 812, dpr: 3, mobile: true, cpu: 4, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36' };
const GAMES = {
  smash: { path: URL0 ? '/smash/?perf=1' : '/smash/index.html?perf=1', ready: 'window.SmashR3 && window.SmashR3.ready',
    play: `(() => { const G = window.__smash; G.demo = true; G.api.startMatch({ mode: 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format }); return true; })()`, touch: { x: 75, y: 650 } },
  sixes: { path: URL0 ? '/sixes/?perf=1&demo' : '/sixes/prototype/index.html?perf=1&demo', ready: 'window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady()', play: 'true', touch: { x: 187, y: 500 } }
};

async function swipe(P, x, y, dir) {
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir], pts = 10;
  await P.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= pts; i++) { await sleep(12); await P.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * 14 * i, y: y + dy * 14 * i }] }); }
  await P.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function runOne(cdp, name, base) {
  const g = GAMES[name], P = await openPage(cdp, PHONE);
  await P.send('Network.setCacheDisabled', { cacheDisabled: true });
  await P.goto(base + g.path);
  await P.until(`!!(${g.ready})`, 90000, name + ' 3D ready');
  await P.ev(g.play);
  // play: a touch every 900 ms (the touch-to-frame figure), the bot plays
  const t0 = Date.now();
  while (Date.now() - t0 < SECS * 1000) {
    await P.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [g.touch] }); await sleep(80);
    await P.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(820);
  }
  // the swipe drill, through the overlay's own buttons
  await P.tap('#mms-perf-chip'); await P.tap('#mms-perf-drillb');
  for (let i = 0; i < 12; i++) {
    const p = await P.until(`(() => { const t = document.querySelector('#mms-pd-t'), z = document.querySelector('#mms-pd-zone'); if (!t || !z) return null;
      const r = z.getBoundingClientRect(); return +t.dataset.n === ${i + 1} ? { dir: t.dataset.dir, x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2 } : null; })()`, 10000, 'drill prompt ' + (i + 1));
    await swipe(P, Math.max(4, p.x), p.y, p.dir); await sleep(700);
  }
  await P.until('!document.querySelector("#mms-perf-drill")', 10000, 'drill end');
  const rep = await P.ev('window.__mmsPerf.report()');
  const errs = [...P.errors, ...P.net];
  await P.send('Target.closeTarget', { targetId: P.targetId }).catch(() => {});
  return { rep, errs };
}

const { cdp, kill } = await launch();
const srv = URL0 ? null : await serve(ROOT);
try {
  for (const name of Object.keys(GAMES)) {
    if (ONLY && ONLY !== name) continue;
    console.log(`\n== ${name}, phone 375x812 @3x, touch, CPU 4x slower, ${SECS} s of play ==`);
    const { rep, errs } = await runOne(cdp, name, URL0 || srv.url);
    console.log(rep);
    if (errs.length) console.log('page errors:\n  ' + [...new Set(errs)].slice(0, 12).join('\n  '));
  }
} finally { cdp.close(); kill(); if (srv) srv.close(); }
