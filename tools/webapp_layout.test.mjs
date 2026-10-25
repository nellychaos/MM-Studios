#!/usr/bin/env node
// Layout of the iOS home-screen app (Nelson 2026-10-25: "a black bar at the bottom and the top menu obscured"). On iOS 18 a home-screen
// app with the black-translucent status bar lays the page out short by the status bar (812 of 874 pt): the fixed layers ended 62 pt
// above the bottom, the canvases (100vh) ran on below them, and their backing store (innerWidth x innerHeight) was stretched to fit.
// The fix (core/brand/mm-studios.css html.mms-app, the canvases sized from their own box) was checked in the iOS Simulator; headless
// Chrome has no status bar, so this locks what it can see:
//   - html.mms-app is set when, and only when, navigator.standalone is true, and the root then reaches the bottom of the screen;
//   - each canvas covers the viewport, and its backing store has the shape of its box (nothing stretched), also after the box
//     changes with no resize event (iOS grows the app to the full screen after boot);
//   - the tab bar ends on the bottom of the screen;
//   - Smash: while the stadium loads, "Loading the stadium" sits above the Today menu's cards (it fell behind them on a short phone).
// node tools/webapp_layout.test.mjs [--game smash|sixes]      (MMS_ROOT=<checkout> to run it on another tree)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage, sleep } from './smoke.mjs';
import { serve } from './mechanics/cdp.mjs';

const ROOT = process.env.MMS_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); // MMS_ROOT: check another checkout (main, to see the old layout fail)
const argv = process.argv.slice(2), only = argv.includes('--game') ? argv[argv.indexOf('--game') + 1] : null;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const SIZES = [{ name: 'phone 375x667', width: 375, height: 667, dpr: 2, mobile: true, cpu: 1, ua: UA }, { name: 'phone 402x874', width: 402, height: 874, dpr: 3, mobile: true, cpu: 1, ua: UA },
  { name: 'desktop 1280x800', width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 }];
const GAMES = [
  { id: 'smash', path: '/smash/index.html', canvases: ['gl', 'cv'], ready: 'window.__smash && window.SmashR3 && (window.SmashR3.ready || window.SmashR3.failed)' },
  { id: 'sixes', path: '/sixes/prototype/index.html', canvases: ['gl', 'c'], ready: 'window.__scoutMenu && window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady()' }
].filter(g => !only || g.id === only);
// the shape of each canvas: its box against the viewport, and its backing store against its box
const SHAPE = ids => `(() => ({ iw: innerWidth, ih: innerHeight, app: document.documentElement.classList.contains('mms-app'),
  root: Math.round(document.documentElement.getBoundingClientRect().height),
  tab: (() => { const t = document.querySelector('.mms-tabbar'); if (!t || t.hidden) return null; const r = t.getBoundingClientRect(); return r.height ? Math.round(r.bottom) : null; })(),
  cv: ${JSON.stringify(ids)}.map(id => { const c = document.getElementById(id); return c && { id, w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }; }).filter(Boolean) }))()`;

let fails = 0;
const check = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !info ? '' : ': ' + info}`); };
const srv = await serve(ROOT), { cdp, kill } = await launch();
try {
  for (const g of GAMES) for (const sz of SIZES) for (const app of sz.mobile ? [false, true] : [false]) {
    const tag = `${g.id} ${sz.name}${app ? ' home-screen app' : ''}`, P = await openPage(cdp, sz);
    await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('ss_help', 'seen'); } catch (e) {}${app ? " Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true });" : ''}` });
    await P.goto(srv.url + g.path);
    await P.until(g.ready, 120000, tag + ' ready'); await sleep(500);
    const s = await P.ev(SHAPE(g.canvases));
    check(`${tag}: html.mms-app ${app ? 'set' : 'not set'}`, s.app === app, JSON.stringify(s.app));
    if (app) check(`${tag}: the root reaches the bottom`, s.root >= s.ih, `${s.root} < ${s.ih}`);
    for (const c of s.cv) { check(`${tag}: #${c.id} covers the viewport`, Math.abs(c.cw - s.iw) <= 1 && Math.abs(c.ch - s.ih) <= 1, `${c.cw}x${c.ch} in ${s.iw}x${s.ih}`);
      check(`${tag}: #${c.id} not stretched`, Math.abs(c.w / c.h / (c.cw / c.ch) - 1) < 0.01, `backing ${c.w}x${c.h} in a ${c.cw}x${c.ch} box`); }
    if (s.tab != null && sz.mobile) check(`${tag}: the tab bar ends on the bottom`, Math.abs(s.tab - s.ih) <= 1, `${s.tab} of ${s.ih}`);
    // the box changes with no resize event: each canvas follows within a few frames
    await P.ev(`${JSON.stringify(g.canvases)}.forEach(id => { document.getElementById(id).style.height = '80%'; })`); await sleep(400);
    const t = await P.ev(SHAPE(g.canvases));
    for (const c of t.cv) check(`${tag}: #${c.id} follows its box with no resize event`, Math.abs(c.w / c.h / (c.cw / c.ch) - 1) < 0.01, `backing ${c.w}x${c.h} in a ${c.cw}x${c.ch} box`);
    const errs = P.errors.filter(e => !e.startsWith('network:')); // the source tree has no /api and no built favicons: 404s here are not the layout's
    check(`${tag}: no console errors`, !errs.length, errs.slice(0, 3).join(' | '));
    await cdp.send('Target.closeTarget', { targetId: P.targetId });
  }
  if (GAMES.some(g => g.id === 'smash')) { // the stadium's models held back: the loading text over the Today menu, on the shortest phone
    const P = await openPage(cdp, SIZES[0]);
    await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__loadY = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, x, y) { if (s === 'Loading the stadium') window.__loadY.push(y); return f.apply(this, arguments); };` });
    await P.send('Fetch.enable', { patterns: [{ urlPattern: '*.glb' }] }); // never continued: the 3D renderer waits
    await P.goto(srv.url + '/smash/index.html');
    await P.until(`window.__loadY.length > 5 && (() => { const l = document.querySelector('.mms-tl__low'); return l && l.getBoundingClientRect().height > 0; })()`, 30000, 'smash loading over the menu');
    const r = await P.ev(`(() => ({ y: window.__loadY[window.__loadY.length - 1], low: Math.round(document.querySelector('.mms-tl__low').getBoundingClientRect().top) }))()`);
    check('smash phone 375x667: the loading text and its bar sit above the Today menu', r.y + 24 <= r.low, `text at ${r.y}, bar to ${r.y + 21}, menu from ${r.low}`);
    await cdp.send('Target.closeTarget', { targetId: P.targetId });
  }
} finally { cdp.close(); kill(); srv.close(); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
