#!/usr/bin/env node
// Sixes test hooks stay off the live site (sixes/prototype/src/hooks.js; docs/flicco-teardown.md, Avoid item 8). A page script on the
// live site must not reach the sim state (G.S: the ball, the phase, the release tick), or it can time every touch of a ranked Daily.
//   node tools/regress/hooks_check.mjs <url of a served Sixes, e.g. http://127.0.0.1:PORT/sixes/>   (the gate runs it on the site build)
// It opens the same server twice in one headless Chrome:
//   live: under a host name that is not a dev host (live.mmstudios.test, mapped to 127.0.0.1 by --host-resolver-rules). The demo
//         innings must play (the HUD overs move, no page errors), window.__G and the hook taker must be gone, ScoutSim frozen, and a walk
//         of everything reachable from window must find no object shaped like the sim state.
//   dev:  at 127.0.0.1 itself. window.__G must be there and the same walk must find G.S (so the walk can see the state when it is there).
import { launch } from '../mechanics/cdp.mjs';

const url0 = process.argv[2];
if (!url0) { console.log('usage: node tools/regress/hooks_check.mjs <url of a served Sixes>'); process.exit(2); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LIVE = 'live.mmstudios.test', u = new URL(url0); u.searchParams.set('demo', ''); u.searchParams.set('mute', '');
const devUrl = u.toString(), liveUrl = devUrl.replace(u.hostname, LIVE);

// everything a page script can reach from window by property names: own names (enumerable or not) and prototypes, no DOM nodes
const WALK = `(() => {
  const isS = o => o && typeof o === 'object' && 'releaseTick' in o && 'phase' in o && 'ball' in o;
  const seen = new Set(), q = [[window, 'window', 0]], hits = []; let n = 0, i = 0;
  while (i < q.length && n < 400000) { const [o, p, d] = q[i++]; if (seen.has(o)) continue; seen.add(o); n++;
    if (isS(o)) { hits.push(p); if (hits.length > 4) break; }
    if (d >= 7 || (typeof Node !== 'undefined' && o instanceof Node) || ArrayBuffer.isView(o) || o instanceof ArrayBuffer) continue;
    let names; try { names = Object.getOwnPropertyNames(o); } catch (e) { continue; }
    for (const k of names) { if (/^\\d+$/.test(k) && +k > 64) continue; let v; try { const ds = Object.getOwnPropertyDescriptor(o, k); v = ds && 'value' in ds ? ds.value : undefined; } catch (e) { continue; }
      if (v && (typeof v === 'object' || typeof v === 'function') && !seen.has(v)) q.push([v, p + '.' + k, d + 1]); }
    try { const pr = Object.getPrototypeOf(o); if (pr && !seen.has(pr)) q.push([pr, p + '.__proto__', d + 1]); } catch (e) { /* none */ } }
  return { hits, walked: n };
})()`;

const { page, close } = await launch({ args: [`--host-resolver-rules=MAP ${LIVE} 127.0.0.1`] });
const fails = [], check = (ok, what, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ': ' + detail : ''}`); if (!ok) fails.push(what); };
const until = async (expr, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.eval(expr).catch(() => false)) return true; await sleep(250); } return false; };
try {
  await page.size(1280, 800);
  // live: the game plays with no hooks on window
  await page.goto(liveUrl);
  check(await until('window.__sceneReady && window.__sceneReady()', 120000), 'live: the 3D scene is ready', liveUrl);
  const ov0 = await page.eval("(document.querySelector('#ss-hud') || {}).textContent || ''");
  const moved = await until(`((document.querySelector('#ss-hud') || {}).textContent || '') !== ${JSON.stringify(ov0)}`, 60000);
  check(moved, 'live: the demo innings plays (the HUD changes)');
  const L = await page.eval(`({ G: typeof window.__G, taker: typeof window.__ssHooks, frozen: Object.isFrozen(window.ScoutSim), names: Object.getOwnPropertyNames(window).filter(k => k.startsWith('__')) })`);
  check(L.G === 'undefined', 'live: window.__G is undefined', L.G);
  check(L.taker === 'undefined', 'live: the hook taker window.__ssHooks is gone', L.taker);
  check(L.frozen, 'live: ScoutSim is frozen (no wrapping Sim.step to catch the state)');
  const allowed = new Set(['__sceneReady', '__r3info', '__ssBooted', '__ssFail', '__THREE__']), extra = L.names.filter(k => !allowed.has(k));
  check(!extra.length, 'live: only __sceneReady, __r3info, the boot flags and the three.js version stamp are on window', extra.join(' '));
  const W = await page.eval(WALK);
  check(!W.hits.length, `live: no sim state reachable from window (${W.walked} objects walked)`, W.hits.join(' '));
  const errs = page.errors.filter(e => !/\/api\/v1|Failed to load resource/.test(e));
  check(!errs.length, 'live: no page errors', errs.slice(0, 3).join(' | '));
  // dev: the hooks are on window for the tools, and the walk finds the state (the walk works)
  page.errors.length = 0;
  await page.goto(devUrl);
  check(await until('window.__G && window.__G.S && window.__sceneReady && window.__sceneReady()', 120000), 'dev: window.__G and the scene are ready', devUrl);
  const D = await page.eval(WALK);
  check(D.hits.length > 0, 'dev: the walk finds the sim state', D.hits.slice(0, 2).join(' '));
} finally { close(); }
console.log(fails.length ? `FAIL Sixes hooks: ${fails.length} check(s) failed` : 'PASS Sixes hooks: none on the live site, all on a dev host');
process.exit(fails.length ? 1 : 0);
