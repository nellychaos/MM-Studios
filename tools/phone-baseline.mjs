#!/usr/bin/env node
// Baseline for the phone-test overlay (core/perf-overlay.js): each game with ?perf=1 in headless Chrome at phone size (375x812,
// touch, CPU 4x slower), the game's own bot playing, a touch every 900 ms, then the scripted swipe drill, then the overlay's own
// plain-text report. The numbers to compare a real phone with go into ~/MM Studios/docs/phone-test.md.
//
//   node tools/phone-baseline.mjs                         all three games, 150 s of play each, served from this repo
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
  sixes: { path: URL0 ? '/sixes/?perf=1&demo' : '/sixes/prototype/index.html?perf=1&demo', ready: 'window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady()', play: 'true', touch: { x: 187, y: 500 } },
  // Swing: Tee off on today's Daily, then the bot plays (the tools/perf.mjs shot) at each touch; the touch is a tap with no drag, so no swing
  swing: { path: URL0 ? '/swing/?perf=1' : '/golf-v3/index.html?perf=1', ready: "document.body.dataset.ready === '1' && !!document.querySelector('#fam [data-play], #fam .mms-cta, #bDaily') && !document.getElementById('mms-load')",
    idle: "(V3.mode === 'aim' || V3.mode === 'putt') && !V3.busy",
    play: "(() => { const p = document.querySelector('#fam [data-play], #fam .mms-cta'); if (p) p.click(); else document.getElementById('bDaily').click(); return true; })()", touch: { x: 320, y: 250 },
    step: `(() => { const G = V3; if (G.mode === 'overview') return document.getElementById('skip').click(); if (G.mode === 'card') { const b = document.getElementById('nx'); return b && b.click(); }
      if (G.mode === 'end') return G.api.startRound('daily');
      if ((G.mode === 'aim' || G.mode === 'putt') && !G.busy) { const h = G.api.H(), d = Math.hypot(h.cup[0] - G.st.ball[0], h.cup[1] - G.st.ball[1]), c = GolfSim.CLUBS.find(c => c.id === G.club), l = GolfSim.SURF[h.surf(...G.st.ball)].pow || 1;
        G.api.play(0, c.id === 'P' ? Math.min(1, Math.sqrt(d * 1.12 / GolfRules.puttMax(d))) : Math.min(1, Math.min(d, G.target) / (c.carry * l) * .97)); } })()` }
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
    if (g.step) await P.ev(g.step).catch(() => {});
    await P.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [g.touch] }); await sleep(80);
    await P.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(820);
  }
  // the swipe drill, through the overlay's own buttons, once the game is idle (a Swing hole build mid-drill shifts the prompts)
  if (g.idle) await P.until(g.idle, 30000, name + ' idle').catch(() => {});
  await P.tap('#mms-perf-chip'); await P.tap('#mms-perf-drillb');
  // follow the drill's current prompt: on a busy machine a late swipe shows as a missed prompt in the report, not as a stuck run
  for (let last = 0, t0 = Date.now(); Date.now() - t0 < 90000;) {
    const p = await P.ev(`(() => { const t = document.querySelector('#mms-pd-t'), z = document.querySelector('#mms-pd-zone'); if (!t || !z) return { done: true };
      const r = z.getBoundingClientRect(); return { n: +t.dataset.n, dir: t.dataset.dir, x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2 }; })()`);
    if (p.done) break;
    if (p.n !== last) { last = p.n; await swipe(P, Math.max(4, p.x), p.y, p.dir); } else await sleep(100);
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
