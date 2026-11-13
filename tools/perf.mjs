#!/usr/bin/env node
// Performance probe for the MM Studios games: load, frame time and its spikes, what makes a spike (shader links, texture
// uploads, garbage collection, layout), draw calls, memory, sim steps per frame and input-to-paint latency. A throwaway
// headless Chrome (tools/smoke.mjs launch: its own free port, its own temp profile, killed at the end) and, for a local
// run, a static server for this repo on its own free port (tools/mechanics/cdp.mjs serve).
//
//   node tools/perf.mjs                      all three games (Smash, Sixes, Swing), desktop and phone (375x812, touch, CPU 4x slower), served from this repo
//   node tools/perf.mjs --game smash --only phone --seconds 20 --json out.json
//   node tools/perf.mjs --url https://scout-smash.vercel.app --game smash     a deployed build instead of the repo
//   --net 4g      emulate a phone link for the load (9 Mbps down, 1.5 up, 85 ms round trip); off by default
//   --check       exit 1 when a budget in tools/perf-budgets.json breaks
//
// Frame spikes: a frame over 25 ms (desktop) or 50 ms (phone). Each one is matched to what ran in it: a shader link
// (WebGL linkProgram, then three.js waits on it), a texture upload, a long task, a garbage collection (the JS heap drops).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage, sleep } from './smoke.mjs';
import { serve } from './mechanics/cdp.mjs';
import { heavyLock } from './regress/lock.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; }, flag = n => argv.includes('--' + n);
const SECS = +opt('seconds', 20), ONLY = opt('only', null), GAME = opt('game', null), URL0 = opt('url', null), NET = opt('net', null), JSON_AT = opt('json', null);
const PROFILES = {
  desktop: { width: 1280, height: 800, dpr: 2, mobile: false, cpu: 1, spike: 25 },
  phone: { width: 375, height: 812, dpr: 3, mobile: true, cpu: 4, spike: 50, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36' }
};
const JITTER = opt('jitter', flag('check') ? '0.6' : null); // --check runs with 0.6 ms of frame-clock noise, so the steady-steps budget means something
const NETS = { '4g': { offline: false, latency: 85, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 } };
const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const r1 = x => x == null ? null : Math.round(x * 10) / 10;

// in the page before any script: the observers and the WebGL wrappers. Times are performance.now() of the page.
const INSTRUMENT = `(() => {
  const P = window.__perf = { lt: [], loaf: [], ev: [], links: [], tex: [], frames: [], marks: {} };
  const po = (type, fn, o) => { try { new PerformanceObserver(l => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...(o || {}) }); } catch (e) { /* not in this browser */ } };
  po('longtask', e => P.lt.push([e.startTime, e.duration]));
  po('long-animation-frame', e => P.loaf.push({ s: e.startTime, d: e.duration, block: e.blockingDuration, render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0,
    layout: e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0,
    scripts: e.scripts.map(s => ({ f: (s.sourceFunctionName || '?') + ' ' + String(s.sourceURL || '').split('/').pop() + ':' + s.sourceCharPosition, d: Math.round(s.duration), inv: String(s.invoker || '').slice(0, 60), fl: Math.round(s.forcedStyleAndLayoutDuration || 0) })) }));
  po('event', e => P.ev.push({ n: e.name, s: e.startTime, d: e.duration, delay: e.processingStart - e.startTime, proc: e.processingEnd - e.processingStart }), { durationThreshold: 16 });
  for (const K of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (K) {
    const wrap = (name, list, tag) => { const f = K.prototype[name]; K.prototype[name] = function () { const t = performance.now(), r = f.apply(this, arguments); list.push([t, performance.now() - t, tag || name]); return r; }; };
    wrap('linkProgram', P.links);
    const gpp = K.prototype.getProgramParameter; K.prototype.getProgramParameter = function (p, n) { const t = performance.now(), r = gpp.call(this, p, n), d = performance.now() - t; if (d > 0.3) P.links.push([t, d, 'wait']); return r; };
    for (const n of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'texImage3D']) wrap(n, P.tex);
    // draw calls per frame for a game that exposes no renderer (Swing's renderer is inside its module): a counter, read in the frame tick
    if (window.__perfCountDraws) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = K.prototype[n]; if (f) K.prototype[n] = function () { P.draws = (P.draws || 0) + 1; return f.apply(this, arguments); }; }
  }
  const raf = window.requestAnimationFrame.bind(window); let prev = 0;
  // --jitter <ms>: noise on the frame timestamps the game sees (a real phone's frame clock is not exact), so a frame loop that sits on a step boundary shows it
  const J = +(new URLSearchParams(location.search).get('__jitter') || window.__perfJitter || 0); if (J) { let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); window.requestAnimationFrame = cb => raf(t => cb(t + (r() - 0.5) * 2 * J)); }
  const tick = t => { const now = performance.now(); if (window.__perfCountDraws) { P.drawsLast = P.draws || 0; P.draws = 0; } if (prev) { const G = window.__smash, X = window.__G, S = G ? G.S : X ? X.S : null; P.frames.push([now, now - prev, S ? S.tick : -1, S ? (S.__id || (S.__id = Math.random())) : 0]); } prev = now; if (P.frames.length > 30000) P.frames.splice(0, 10000); raf(tick); };
  raf(tick);
})();`;

const GAMES = {
  smash: {
    path: '/smash/index.html', // by its file name, so --ref-files smash/index.html applies
    ready: 'window.SmashR3 && (window.SmashR3.ready || window.SmashR3.failed)',
    stats: '(() => { const R = window.SmashR3; if (!R || !R.ready) return null; const s = R.stats(); return { calls: s.calls, tris: s.tris, pr: R.perf && R.perf.pixelRatio }; })()',
    play: `(() => { const G = window.__smash; G.demo = true; G.api.startMatch({ mode: 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format }); return G.cur.surface; })()`,
    keys: ['d', 'a'], touchAt: (w, h) => ({ x: w * 0.2, y: h * 0.8 })
  },
  sixes: {
    path: '/sixes/prototype/index.html?demo',
    ready: 'window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady()',
    stats: '(() => { const i = window.__r3info && window.__r3info(); return i && { calls: i.calls, tris: i.tris, progs: i.progs, texs: i.texs, geos: i.geos }; })()',
    play: 'window.__G.venue',
    keys: ['d', 'a'], touchAt: (w, h) => ({ x: w * 0.5, y: h * 0.6 })
  },
  swing: { // Scout Swing: golf-v3/ in the repo, /swing/ on the site
    path: '/golf-v3/index.html', countDraws: true,
    ready: "document.body.dataset.ready === '1'", // the first frame drawn (game.js frame())
    stats: "(() => { const c = document.querySelector('#stage canvas'); return { calls: window.__perf.drawsLast, pr: c && c.clientWidth ? Math.round(c.width / c.clientWidth * 100) / 100 : null }; })()",
    // first tee shot: from the title, Tee off (today's Daily), Skip on the flyby, until Scout can swing (the hole built and its shaders warm)
    title: "!!document.querySelector('#fam [data-play], #fam .mms-cta, #bDaily') && !document.getElementById('mms-load')",
    teeOff: "(() => { const p = document.querySelector('#fam [data-play], #fam .mms-cta'); if (p) p.click(); else document.getElementById('bDaily').click(); return true; })()",
    firstShot: "(() => { if (V3.mode === 'overview') document.getElementById('skip').click(); return (V3.mode === 'aim' || V3.mode === 'putt') && !V3.busy; })()",
    play: 'V3.R && V3.R.key',
    // the bot plays the round (the qa-smoke shot: the suggested club at the pin), skips each flyby and hole card; run at each input tick
    step: `(() => { const G = V3; if (G.mode === 'overview') { document.getElementById('skip').click(); return 'skip'; } if (G.mode === 'card') { const b = document.getElementById('nx'); if (b && !G.taking) { if (G.hi + 1 < G.R.holes.length) (window.__perf.nx = window.__perf.nx || []).push(performance.now()); b.click(); } return 'card'; }
      if ((G.mode === 'aim' || G.mode === 'putt') && !G.busy) { const h = G.api.H(), d = Math.hypot(h.cup[0] - G.st.ball[0], h.cup[1] - G.st.ball[1]), c = GolfSim.CLUBS.find(c => c.id === G.club), l = GolfSim.SURF[h.surf(...G.st.ball)].pow || 1;
        G.api.play(0, c.id === 'P' ? Math.min(1, Math.sqrt(d * 1.12 / GolfRules.puttMax(d))) : Math.min(1, Math.min(d, G.target) / (c.carry * l) * .97)); return 'shot'; } return G.mode; })()`,
    keys: [], touchAt: (w, h) => ({ x: w * 0.85, y: h * 0.3 }) // a tap with no drag: the stage starts a stroke and cancels it (no swing)
  }
};

async function runOne(cdp, gameName, profName, base, o = {}) { const FLOW = o.flow ?? flag('play-flow');
  const g = GAMES[gameName], prof = PROFILES[profName], P = await openPage(cdp, prof), out = { game: gameName, profile: profName };
  try {
    if (JITTER) await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__perfJitter = ${+JITTER};` });
    if (g.countDraws) await P.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__perfCountDraws = 1;' });
    await P.send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENT });
    if (opt('inject', null)) await P.send('Page.addScriptToEvaluateOnNewDocument', { source: opt('inject') }); // --inject <js>: an experiment before the game starts
    if (opt('storage', null)) await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { ${opt('storage').split(',').map(kv => `localStorage.setItem(${JSON.stringify(kv.split('=')[0])}, ${JSON.stringify(kv.split('=').slice(1).join('='))});`).join(' ')} } catch (e) {}` }); // --storage k=v,k2=v2: settings before the game starts
    await P.send('Network.setCacheDisabled', { cacheDisabled: true });
    if (NET && NETS[NET]) await P.send('Network.emulateNetworkConditions', NETS[NET]);
    const bytes = { total: 0, n: 0, big: [] }, urls = new Map();
    const tag = (m, fn) => cdp.on(m, fn, P.s);
    tag('Network.responseReceived', p => urls.set(p.requestId, p.response.url));
    tag('Network.loadingFinished', p => { bytes.total += p.encodedDataLength; bytes.n++; bytes.big.push([p.encodedDataLength, (urls.get(p.requestId) || '').split('/').slice(-2).join('/')]); });
    const url = base + (base.startsWith('http') && URL0 ? (gameName === 'sixes' && !FLOW ? '?demo' : '') : FLOW && gameName === 'sixes' ? '/sixes/prototype/index.html' : g.path);
    if (flag('profile-load')) { await P.send('Profiler.enable'); await P.send('Profiler.setSamplingInterval', { interval: 500 }); await P.send('Profiler.start'); }
    const tNav = Date.now(); await P.goto(url);
    // time to 3D: poll the page until the renderer is ready (and, for Sixes, the ground is built and warm)
    let t3d = null; for (let i = 0; i < 1200; i++) { if (await P.ev(`!!(${g.ready})`, 15000).catch(() => false)) { t3d = await P.ev('performance.now()'); break; } await sleep(50); }
    if (flag('profile-load')) { const { profile } = await P.send('Profiler.stop'); out.loadProfile = selfTime(profile); }
    const nav = await P.ev(`(() => { const n = performance.getEntriesByType('navigation')[0]; return n && { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd }; })()`);
    out.load = { dcl: r1(nav && nav.dcl), load: r1(nav && nav.load), to3d: r1(t3d), wallTo3d: Date.now() - tNav, failed: await P.ev('!!(window.SmashR3 && window.SmashR3.failed)') };
    out.gl = await P.ev(`(() => { const c = document.createElement('canvas').getContext('webgl2'), e = c && c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })()`);
    if (NET) await P.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    out.bytes = { totalKB: Math.round(bytes.total / 1024), requests: bytes.n, biggest: bytes.big.sort((a, b) => b[0] - a[0]).slice(0, 8).map(([b, u]) => `${Math.round(b / 1024)} KB ${u}`) };
    const linksAtLoad = await P.ev('window.__perf.links.length'), texAtLoad = await P.ev('window.__perf.tex.length');
    out.load.shaderLinks = linksAtLoad; out.load.texUploads = texAtLoad;
    out.load.longTasks = await P.ev(`window.__perf.lt.filter(x => x[0] < ${t3d || 1e9}).map(x => Math.round(x[1])).sort((a, b) => b - a).slice(0, 8)`);
    out.load.longTaskTotal = await P.ev(`Math.round(window.__perf.lt.filter(x => x[0] < ${t3d || 1e9}).reduce((s, x) => s + x[1], 0))`);

    // --play-flow (Sixes, from the title): tap Play and time until the first ball can be played (the Daily's ground built and warm)
    if (FLOW && gameName === 'sixes') { const t0 = await P.ev('performance.now()');
      await P.until(`window.__scoutMenu && window.__scoutMenu.state.screen === 'title' && !!document.querySelector('[data-play]')`, 60000, 'title').catch(() => {});
      const tTitle = await P.ev('performance.now()'); await P.tap('[data-play]').catch(e => { out.flowErr = e.message; });
      await P.until(`window.__scoutMenu.state.screen === 'play' && window.__sceneReady && window.__sceneReady() && window.__G.S.phase === 'runup'`, 120000, 'first ball').catch(e => { out.flowErr = e.message; });
      const tPlay = await P.ev('performance.now()'); out.flow = { titleAt: r1(tTitle), tapToBallMs: r1(tPlay - tTitle), firstBallAt: r1(tPlay), venue: await P.ev('window.__G.venue') }; }
    if (g.firstShot) { await P.until(g.title, 60000, 'title').catch(e => { out.flowErr = e.message; }); const tTitle = await P.ev('performance.now()');
      await P.ev(g.teeOff).catch(e => { out.flowErr = e.message; }); await P.until(g.firstShot, 60000, 'first tee shot').catch(e => { out.flowErr = e.message; });
      const tShot = await P.ev('performance.now()'); out.flow = { titleAt: r1(tTitle), tapToBallMs: r1(tShot - tTitle), firstBallAt: r1(tShot), venue: await P.ev('V3.R && V3.R.holes.join(",")').catch(() => null) }; }
    if (o.loadOnly) { await P.close(); return out; }
    // play: a match (Smash, the demo bot plays Scout) or the demo innings (Sixes)
    out.venue = await P.ev(g.play);
    // the first input of a visit starts the audio (a one-time cost): it happens here, before the measured window, and is reported apart
    await sleep(2500); // the match or innings start (world build, first frames) settles first, so its tasks are not put on the input
    const tIn = await P.ev('performance.now()');
    const input = async i => { if (g.step) await P.ev(g.step).catch(() => {}); if (prof.mobile) { const p = g.touchAt(prof.width, prof.height); await P.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }).catch(() => {}); await sleep(120); await P.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {}); }
      else if (g.keys.length) { const k = g.keys[i % g.keys.length]; await P.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: 'Key' + k.toUpperCase(), text: k }).catch(() => {}); await sleep(120); await P.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: 'Key' + k.toUpperCase() }).catch(() => {}); } };
    await input(0); await sleep(2500);
    out.firstInput = { longTaskMs: await P.ev(`Math.round(Math.max(0, ...window.__perf.lt.filter(x => x[0] >= ${tIn}).map(x => x[1])))`),
      scripts: await P.ev(`window.__perf.loaf.filter(x => x.s >= ${tIn} && x.d > 50).flatMap(x => x.scripts.filter(s => s.d > 10).map(s => s.f + ' ' + s.d + 'ms' + (s.inv ? ' (' + s.inv + ')' : '')))`) };
    const T0 = await P.ev('performance.now()');
    const heap = [], stats = [];
    const sampler = (async () => { while (true) { const now = await P.ev('performance.now()').catch(() => null); if (now == null || now - T0 > SECS * 1000) break;
      const h = await P.send('Runtime.getHeapUsage').catch(() => null); if (h) heap.push([now, h.usedSize / 1048576]);
      const s = await P.ev(g.stats).catch(() => null); if (s) stats.push(s); await sleep(200); } })();
    // input: a key (desktop) or a touch (phone) every 900 ms, so the Event Timing entries give input-to-next-paint during play
    const inputs = (async () => { let i = 1; const t0 = Date.now(); while (Date.now() - t0 < SECS * 1000 - 500) { await sleep(900); await input(i++); } })();
    let profAt = 0; if (flag('profile')) { await P.send('Profiler.enable'); await P.send('Profiler.setSamplingInterval', { interval: 200 }); profAt = await P.ev('performance.now()'); await P.send('Profiler.start'); }
    await Promise.all([sampler, inputs]);
    let cpuProf = null; if (flag('profile')) { const { profile } = await P.send('Profiler.stop'); out.cpu = selfTime(profile); cpuProf = profile; }
    const T1 = T0 + SECS * 1000;
    const D = await P.ev(`(() => { const P = window.__perf, w = x => x >= ${T0} && x <= ${T1};
      return { frames: P.frames.filter(f => w(f[0])), lt: P.lt.filter(x => w(x[0])), loaf: P.loaf.filter(x => w(x.s)), ev: P.ev.filter(x => w(x.s)), links: P.links.filter(x => w(x[0])), tex: P.tex.filter(x => w(x[0]) && x[1] > 1) }; })()`);
    const gaps = D.frames.map(f => f[1]), spikeAt = prof.spike;
    // sim steps per frame (ticks advanced between two frames of the same sim state): an uneven count moves the ball and players unevenly
    const steps = []; for (let i = 1; i < D.frames.length; i++) { const a = D.frames[i - 1], b = D.frames[i]; if (a[3] === b[3] && a[2] >= 0 && b[2] > a[2]) steps.push(b[2] - a[2]); }
    const hist = {}; for (const s of steps) hist[s] = (hist[s] || 0) + 1;
    // judder: frames one tick off the usual count (3 or 5 at 60 Hz). Hit-stop, slow motion and dropped frames are not counted as judder
    const mode = +Object.entries(hist).sort((a, b) => b[1] - a[1])[0]?.[0] || 0, off = (hist[mode - 1] || 0) + (hist[mode + 1] || 0);
    // garbage collection: a drop of the JS heap between two samples
    let gcs = 0, alloc = 0; for (let i = 1; i < heap.length; i++) { const d = heap[i][1] - heap[i - 1][1]; if (d < -0.5) gcs++; else if (d > 0) alloc += d; }
    // what each spike frame held
    const spikes = D.frames.filter(f => f[1] > spikeAt).map(f => { const t1 = f[0], t0 = t1 - f[1], inF = x => x >= t0 - 1 && x <= t1;
      const lk = D.links.filter(x => inF(x[0])), tx = D.tex.filter(x => inF(x[0])), lf = D.loaf.find(x => x.s <= t1 && x.s + x.d >= t0);
      return { at: Math.round(t1 - T0), ms: Math.round(f[1]), links: lk.length, linkMs: Math.round(lk.reduce((s, x) => s + x[1], 0)), tex: tx.length, texMs: Math.round(tx.reduce((s, x) => s + x[1], 0)),
        scripts: lf ? lf.scripts.slice(0, 3).map(s => `${s.f} ${s.d}ms${s.fl ? ' layout ' + s.fl : ''}`) : [], render: lf ? Math.round(lf.render) : null,
        cpu: cpuProf ? selfTime(cpuProf, [(t0 - profAt) * 1000 + cpuProf.startTime, (t1 - profAt) * 1000 + cpuProf.startTime], 5).top : null }; });
    const m = (k) => stats.map(s => s[k]).filter(x => x != null);
    out.play = {
      seconds: SECS, frames: gaps.length, fps: r1(gaps.length / SECS), p50: r1(pct(gaps, 0.5)), p95: r1(pct(gaps, 0.95)), p99: r1(pct(gaps, 0.99)), max: r1(Math.max(...gaps)),
      spikes: spikes.length, spikeOver: spikeAt, longTasks: D.lt.length, longTaskMax: r1(Math.max(0, ...D.lt.map(x => x[1]))), longTasksOver50: D.lt.filter(x => x[1] > 50).length,
      shaderLinks: D.links.filter(x => x[2] === 'linkProgram').length, linkMs: Math.round(D.links.reduce((s, x) => s + x[1], 0)), texUploads: D.tex.length,
      gcs, allocMBs: r1(alloc / SECS), heapMB: r1(heap.length ? heap[heap.length - 1][1] : null),
      calls: pct(m('calls'), 0.5), callsMax: Math.max(0, ...m('calls')), tris: pct(m('tris'), 0.5), pixelRatio: pct(m('pr'), 0.5), progs: pct(m('progs'), 0.5),
      steps: hist, unevenPct: r1(steps.length ? off / steps.length * 100 : 0), inputMs: D.ev.length ? { n: D.ev.length, p50: r1(pct(D.ev.map(e => e.d), 0.5)), max: r1(Math.max(...D.ev.map(e => e.d))), delayMax: r1(Math.max(...D.ev.map(e => e.delay))),
        byName: Object.fromEntries([...new Set(D.ev.map(e => e.n))].map(n => { const E = D.ev.filter(e => e.n === n); return [n, { n: E.length, p50: r1(pct(E.map(e => e.d), 0.5)), proc: r1(pct(E.map(e => e.proc), 0.5)) }]; })) } : 'all under 16 ms',
      worst: spikes.sort((a, b) => b.ms - a.ms).slice(0, 6),
      loafTop: topScripts(D.loaf)
    };
    if (g.firstShot && out.flow) out.play.firstShot = out.flow.firstBallAt;
    // Swing: each Next hole tap in the window (not the last card's: that opens the round's result) and the longest main-thread task in the 3 s after it
    // (the hole change); nextHoleMax can carry a budget. And the quality tier the page chose (golf-v3/quality.js)
    if (gameName === 'swing') { const nx = await P.ev(`(window.__perf.nx || []).filter(t => t >= ${T0} && t <= ${T1})`).catch(() => []), lt = await P.ev('window.__perf.lt').catch(() => []);
      out.play.nextHole = { tier: await P.ev('window.SwingQ ? SwingQ.tier + (SwingQ.lite ? \' lite\' : \'\') : null').catch(() => null), n: nx.length, longTaskMax: r1(Math.max(0, ...nx.flatMap(t => lt.filter(x => x[0] >= t - 5 && x[0] <= t + 3000).map(x => x[1])))) }; out.play.nextHoleMax = out.play.nextHole.longTaskMax; }
  } catch (e) { out.error = e.message; }
  await P.close();
  return out;
}
// --profile: self time by function over the play window, as a share of the main thread's busy time, and the GC share
function selfTime(prof, win, n = 14) {
  const self = new Map(), byId = new Map(prof.nodes.map(n => [n.id, n])); let total = 0, t = prof.startTime;
  prof.samples.forEach((id, i) => { const dt = prof.timeDeltas[i] || 0, f = byId.get(id).callFrame; t += dt; if (win && (t < win[0] || t > win[1])) return; total += dt;
    const key = `${f.functionName || '(anonymous)'} ${f.url ? f.url.split('/').pop() + ':' + (f.lineNumber + 1) : ''}`.trim(); self.set(key, (self.get(key) || 0) + dt); });
  const idle = (self.get('(idle)') || 0) + (self.get('(program)') || 0), busy = total - idle;
  return { busyPct: Math.round(busy / total * 100), gcPct: Math.round((self.get('(garbage collector)') || 0) / busy * 100),
    top: [...self].filter(([k]) => !/^\((idle|program)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => win ? `${Math.round(v / 1000)}ms ${k}` : `${(v / busy * 100).toFixed(1)}% ${k}`) };
}
// the scripts that cost the most across the long animation frames of the window
function topScripts(loaf) {
  const by = new Map(); for (const f of loaf) for (const s of f.scripts) by.set(s.f, (by.get(s.f) || 0) + s.d);
  return [...by].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([f, d]) => `${d} ms ${f}`);
}

function line(r) {
  if (r.error) return `${r.game} ${r.profile}: ERROR ${r.error}`;
  const L = r.load, p = r.play;
  return [`${r.game} ${r.profile} (${r.venue}; GL ${r.gl})`,
    ...(r.flow ? [`  play flow: title at ${r.flow.titleAt} ms, ${r.game === 'swing' ? 'Tee off and Skip -> first tee shot' : 'Play tapped -> first ball'} ${r.flow.tapToBallMs} ms (at ${r.flow.firstBallAt} ms, ${r.flow.venue})${r.flowErr ? ' ERROR ' + r.flowErr : ''}`] : []),
    `  load: DOM ${L.dcl} ms, load ${L.load} ms, 3D ready ${L.to3d} ms; ${r.bytes.totalKB} KB in ${r.bytes.requests} requests; ${L.shaderLinks} shader links, ${L.texUploads} texture uploads; long tasks before 3D: ${L.longTaskTotal} ms (${L.longTasks.join(', ')})`,
    ...(p.nextHole ? [`  next hole: ${p.nextHole.n} taps, longest task in the 3 s after a tap ${p.nextHole.longTaskMax} ms${p.nextHole.tier ? `; quality tier ${p.nextHole.tier}` : ''}`] : []),
    `  play ${p.seconds} s: ${p.fps} fps, frame p50 ${p.p50} / p95 ${p.p95} / p99 ${p.p99} / max ${p.max} ms; ${p.spikes} frames over ${p.spikeOver} ms; long tasks ${p.longTasks} (max ${p.longTaskMax} ms, ${p.longTasksOver50} over 50)`,
    `  in play: ${p.shaderLinks} shader links (${p.linkMs} ms), ${p.texUploads} texture uploads over 1 ms; ${p.gcs} GCs, ${p.allocMBs} MB/s allocated, heap ${p.heapMB} MB`,
    `  draw calls ${p.calls} (max ${p.callsMax}), ${Math.round((p.tris || 0) / 1000)}k triangles${p.pixelRatio ? ', pixel ratio ' + p.pixelRatio : ''}${p.progs ? ', programs ' + p.progs : ''}`,
    `  first input (starts the audio): longest task ${r.firstInput ? r.firstInput.longTaskMs : '?'} ms${r.firstInput && r.firstInput.scripts.length ? ': ' + r.firstInput.scripts.join(' | ') : ''}`,
    `  sim steps per frame: ${JSON.stringify(p.steps)} (${p.unevenPct}% one tick off); input to paint: ${typeof p.inputMs === 'string' ? p.inputMs : `${p.inputMs.n} events over 16 ms, p50 ${p.inputMs.p50}, max ${p.inputMs.max}, wait max ${p.inputMs.delayMax} ${JSON.stringify(p.inputMs.byName)}`}`,
    ...p.worst.map(s => `    spike +${s.at} ms: ${s.ms} ms; links ${s.links} (${s.linkMs} ms), tex ${s.tex} (${s.texMs} ms), render ${s.render} ms; ${s.scripts.join(' | ')}${s.cpu ? '\n        cpu: ' + s.cpu.join(' | ') : ''}`),
    ...(p.loafTop.length ? ['  long-frame scripts: ' + p.loafTop.join(' | ')] : []),
    ...(r.loadProfile ? [`  load profile: main thread busy ${r.loadProfile.busyPct}%, GC ${r.loadProfile.gcPct}% of busy; self time:`, ...r.loadProfile.top.map(t => '      ' + t)] : []),
    ...(r.cpu ? [`  profile: main thread busy ${r.cpu.busyPct}%, GC ${r.cpu.gcPct}% of busy; self time:`, ...r.cpu.top.map(t => '      ' + t)] : [])].join('\n');
}

async function main() {
  await heavyLock('perf'); // one heavy job at a time on this machine (an overlap with a gate or the baselines broke the budgets)
  const over = {}; // --ref <git ref> --ref-files a,b: serve those repo files as they are at that ref (a before / after on the same machine and minute)
  if (opt('ref', null)) for (const f of (opt('ref-files', '') || '').split(',').filter(Boolean)) over['/' + f] = (await import('node:child_process')).execFileSync('git', ['show', `${opt('ref')}:${f}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 27 });
  if (opt('sixes-bundle', null)) over['/sixes/prototype/app3d.bundle.js'] = fs.readFileSync(opt('sixes-bundle'), 'utf8'); // a debug build (unminified) for readable profiles
  const srv = URL0 ? null : await serve(ROOT, over), base = URL0 || srv.url;
  const { cdp, kill } = await launch();
  const stop = () => { cdp.close(); kill(); if (srv) srv.close(); };
  process.on('SIGINT', () => { stop(); process.exit(130); });
  const all = [];
  try {
    for (const gname of GAME ? [GAME] : ['smash', 'sixes', 'swing']) for (const pname of ONLY ? [ONLY] : ['desktop', 'phone']) {
      const r = await runOne(cdp, gname, pname, base); all.push(r); console.log(line(r) + '\n');
    }
  } finally { stop(); }
  if (flag('check') && (!GAME || GAME === 'sixes')) { const { cdp: cdp2, kill: kill2 } = await launch(); const srv2 = URL0 ? null : await serve(ROOT); const base2 = URL0 || srv2.url;
    try { for (const pname of ONLY ? [ONLY] : ['desktop', 'phone']) { const r = await runOne(cdp2, 'sixes', pname, base2, { flow: true, loadOnly: true }); console.log(`sixes ${pname} load to the first ball: title at ${r.flow && r.flow.titleAt} ms, first ball at ${r.flow && r.flow.firstBallAt} ms${r.flowErr ? ' ERROR ' + r.flowErr : ''}`);
        const t = all.find(x => x.game === 'sixes' && x.profile === pname); if (t) t.play.firstBall = r.flow ? r.flow.firstBallAt : null; }
      // a page that runs no animation frames (a background tab, a hidden or zero-size window) still gets its ground built and warm
      const P = await openPage(cdp2, PROFILES.desktop); await P.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame = () => 0;' });
      await P.goto(base2 + (URL0 ? '' : '/sixes/prototype/index.html')); const t0 = Date.now(); let ok = false;
      while (Date.now() - t0 < 20000) { ok = await P.ev('!!(window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady())').catch(() => false); if (ok) break; await sleep(250); }
      await P.close(); const t = all.find(x => x.game === 'sixes'); if (t) t.play.noFramesReady = ok ? 1 : 0; console.log(`sixes with no animation frames: ${ok ? 'ground built and warm' : 'NOT READY after 20 s'}`);
    } finally { cdp2.close(); kill2(); if (srv2) srv2.close(); } }
  if (JSON_AT) fs.writeFileSync(JSON_AT, JSON.stringify(all, null, 1));
  if (flag('check')) {
    const B = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/perf-budgets.json'), 'utf8')); let bad = 0;
    for (const r of all) { const b = (B[r.game] || {})[r.profile]; if (!b) continue; if (r.error) { console.log(`FAIL ${r.game} ${r.profile}: ${r.error}`); bad++; continue; }
      for (const [k, max] of Object.entries(b)) { const v = k === 'to3d' ? r.load.to3d : r.play[k]; if (k === 'noFramesReady' ? v !== 1 : v == null || v > max) { console.log(`FAIL ${r.game} ${r.profile}: ${k} ${v} over the budget ${max}`); bad++; } } }
    console.log(bad ? `FAILED: ${bad} budgets broken` : 'PASSED: every budget holds'); process.exit(bad ? 1 : 0);
  }
}
await main();
