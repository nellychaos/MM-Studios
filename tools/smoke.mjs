#!/usr/bin/env node
// Pre-deploy smoke test for the MM Studios games (Scout Smash and Scout Sixes). No npm packages: it starts a throwaway
// headless Chrome and drives it over the DevTools protocol with Node's own WebSocket (Node 22 or later).
//
//   node tools/smoke.mjs https://scout-smash.vercel.app https://scout-sixes.vercel.app
//   node tools/smoke.mjs http://localhost:8840/ --game smash --only phone --venues --shots /tmp/shots
//
// Each URL runs at desktop size (1280x800) and at phone size (375x812, touch, CPU slowed 4x). It checks that the title
// renders, the 3D renderer is ready, the console has no errors, the game's own bot plays points or balls, a ranked daily
// saves a record, a practice replay leaves that record alone, and (on https) the service worker registers. It prints the
// frame rate and the draw calls, and exits 1 on any failure.
//
// Chrome safety: Chrome picks its own free debugging port (--remote-debugging-port=0, read back from DevToolsActivePort in
// a new temp profile), the tool checks that the browser it reached is that one (one page, about:blank) and it kills that
// Chrome and deletes the profile at the end. It never connects to a browser it did not start.
import { HEADLESS } from './chrome.cjs'; // --headless=new --mute-audio: no test plays sound
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2), flag = n => argv.includes('--' + n), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const valued = new Set(['only', 'shots', 'chrome', 'game', 'allow']);
const urls = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(argv[i - 1].slice(2))));
const MAIN = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href; // imported by a QA script: export the helpers only
if (MAIN && (!urls.length || flag('help'))) {
  console.log(`usage: node tools/smoke.mjs <url> [<url>...] [--game smash|sixes] [--only desktop|phone] [--venues] [--shots <dir>] [--allow <regex>] [--profile] [--chrome <path>]
  --venues  also measure the frame rate and draw calls at every venue (Smash surfaces, Sixes grounds)
  --shots   save a screenshot of each step into <dir>
  --allow   ignore console errors that match the regex
  --profile record a CPU profile of the play window and print the top costs`);
  process.exit(urls.length ? 0 : 2);
}
const CHROME = opt('chrome') || process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const SHOTS = opt('shots'), ALLOW = opt('allow') ? new RegExp(opt('allow')) : null;
const PROFILES = {
  desktop: { width: 1280, height: 800, dpr: 2, mobile: false, cpu: 1 },
  phone: { width: 375, height: 812, dpr: 3, mobile: true, cpu: 4, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36' }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

// ---------- Chrome ----------
async function launch({ onLost } = {}) { // onLost(why): a caller that handles a lost Chrome itself (else the run stops here)
  if (!CHROME) throw new Error('Chrome not found: pass --chrome <path>');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mms-smoke-'));
  const proc = spawn(CHROME, [...HEADLESS, '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
    '--enable-unsafe-swiftshader', ...(process.env.CHROME_EXTRA ? process.env.CHROME_EXTRA.split(' ') : []), 'about:blank'], { stdio: 'ignore' }); // CHROME_EXTRA: more flags (e.g. --use-angle=swiftshader for a software GPU)
  const kill = () => { try { proc.kill('SIGKILL'); } catch (e) { /* gone already */ } try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* in use */ } };
  const file = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(file); i++) await sleep(100);
  if (!fs.existsSync(file)) { kill(); throw new Error('Chrome did not start'); }
  let txt = ''; for (let i = 0; i < 20 && txt.split('\n').length < 2; i++) { txt = fs.readFileSync(file, 'utf8'); await sleep(50); }
  const [port, wsPath] = txt.trim().split('\n');
  const ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(), list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const pages = list.filter(t => t.type === 'page');
  if (!ver.webSocketDebuggerUrl.endsWith(wsPath) || pages.length !== 1 || pages[0].url !== 'about:blank') { kill(); throw new Error(`port ${port} is not the Chrome this tool started; stopped without sending commands`); }
  const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const cdp = new CDP(ws);
  // Chrome gone (a crash, or another process killed it): say so and stop, instead of waiting for ever on calls that cannot answer
  let ending = false; const lost = why => { if (ending || cdp.closing) return; if (onLost) { ending = true; kill(); onLost(why); return; } console.log(`\nFAIL  Chrome ended during the run (${why}); the results above are incomplete`); kill(); process.exit(1); };
  proc.on('exit', (code, sig) => lost(`exit code ${code}, signal ${sig}`)); ws.onclose = () => lost('the DevTools connection closed');
  return { cdp, kill: () => { ending = true; kill(); }, port };
}
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.wait = new Map(); this.subs = []; ws.onmessage = m => this.msg(JSON.parse(m.data)); }
  msg(d) {
    if (d.id && this.wait.has(d.id)) { const { res, rej, method } = this.wait.get(d.id); this.wait.delete(d.id); d.error ? rej(new Error(`${method}: ${d.error.message}`)) : res(d.result); return; }
    for (const s of this.subs) if (s.method === d.method && (!s.session || s.session === d.sessionId)) s.fn(d.params);
  }
  send(method, params = {}, sessionId) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); return new Promise((res, rej) => this.wait.set(id, { res, rej, method })); }
  on(method, fn, session) { this.subs.push({ method, fn, session }); }
  close() { this.closing = true; try { this.ws.close(); } catch (e) { /* closed */ } }
}

// a page in its own browser context (fresh storage, so every run starts as a new player)
async function openPage(cdp, prof) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId: s } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const P = { s, targetId, browserContextId, prof, errors: [], warns: [], interventions: [], net: [], urls: new Map(), crashed: false, send: (m, p) => cdp.send(m, p, s) };
  cdp.on('Runtime.exceptionThrown', p => P.errors.push('exception: ' + (p.exceptionDetails.exception ? p.exceptionDetails.exception.description || p.exceptionDetails.exception.value : p.exceptionDetails.text).toString().split('\n').slice(0, 3).join(' | ')), s);
  cdp.on('Runtime.consoleAPICalled', p => { const t = p.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300); if (p.type === 'error' || p.type === 'assert') P.errors.push('console.error: ' + t); else if (p.type === 'warning') P.warns.push(t); }, s);
  cdp.on('Log.entryAdded', p => { if (p.entry.level === 'error' && p.entry.source === 'intervention') P.interventions.push(p.entry.text.slice(0, 160)); else if (p.entry.level === 'error') P.errors.push(`${p.entry.source}: ${p.entry.text}${p.entry.url ? ' ' + p.entry.url : ''}`.slice(0, 300)); }, s);
  // every request must load: a 404 or a failed request fails the run (a missing module once dropped Smash to 2D with no visible error)
  cdp.on('Network.requestWillBeSent', p => P.urls.set(p.requestId, p.request.url), s);
  cdp.on('Network.responseReceived', p => { if (p.response.status >= 400) P.net.push(`${p.response.status} ${p.response.url}`); }, s);
  cdp.on('Network.loadingFailed', p => { if (!p.canceled && p.errorText !== 'net::ERR_ABORTED') P.net.push(`${p.errorText} ${P.urls.get(p.requestId) || ''}`); }, s); // aborted = the page navigated on
  cdp.on('Inspector.targetCrashed', () => { P.crashed = true; }, s); // the tab died (out of memory, a GPU or renderer crash): every later call would wait for ever
  await Promise.all(['Runtime.enable', 'Log.enable', 'Page.enable', 'Network.enable', 'Inspector.enable'].map(m => P.send(m)));
  await P.send('Emulation.setDeviceMetricsOverride', { width: prof.width, height: prof.height, deviceScaleFactor: prof.dpr, mobile: prof.mobile });
  if (prof.mobile) { await P.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await P.send('Emulation.setUserAgentOverride', { userAgent: prof.ua, platform: 'Android' }); }
  if (prof.cpu > 1) await P.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });
  // MMS_FAKE_DAY=YYYY-MM-DD: the page lives on that day (UTC), the time of day as now (tools/fakeday.cjs does the same for Node), to
  // prove a run on each weekday: the Daily rules change by weekday (core/games.js dailyRules)
  if (/^\d{4}-\d{2}-\d{2}$/.test(process.env.MMS_FAKE_DAY || '')) { const shift = Date.parse(process.env.MMS_FAKE_DAY + 'T00:00:00Z') + (Date.now() % 864e5) - Date.now();
    await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const R = Date, s = ${shift}; function D(...a) { if (!new.target) return new R(R.now() + s).toString(); return a.length ? new R(...a) : new R(R.now() + s); }
      D.prototype = R.prototype; D.now = () => R.now() + s; D.parse = R.parse; D.UTC = R.UTC; window.Date = D; })();` }); }
  // a frame counter, and a time warp for the long flows: the game sees rAF and performance.now run k times faster (k = 1 when measuring)
  await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const pn = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); let off = 0, last = pn(), frames = 0;
    window.__smokeWarp = 1; performance.now = () => pn() + off;
    window.requestAnimationFrame = cb => raf(t => { const r = pn(); if (window.__smokeWarp > 1) off += (r - last) * (window.__smokeWarp - 1); last = r; cb(t + off); });
    let prev = 0; const gaps = []; const tick = t => { frames++; if (prev) { gaps.push(t - prev); if (gaps.length > 2000) gaps.shift(); } prev = t; raf(tick); }; raf(tick);
    window.__smokeFrames = () => frames; window.__smokeGaps = n => gaps.slice(-n); })();` });
  // the JS heap and the renderer's GPU objects, read after each step, so a crash report says how memory grew
  P.mem = []; P.memNote = () => P.mem.length ? '; JS heap by step: ' + P.mem.map(m => `${m.step} ${m.heapMB} MB` + (m.tex !== '?' ? ` (${m.tex} textures, ${m.geo} geometries)` : '')).join(' > ') : '';
  P.sample = async step => { if (P.crashed) return; try { const h = await Promise.race([P.send('Runtime.getHeapUsage'), sleep(5000).then(() => null)]); if (!h) return;
    const g = await Promise.race([P.send('Runtime.evaluate', { expression: '(() => { const r = window.SmashR3 && window.SmashR3.renderer || window.__r3info && window.__r3info(); const m = r && r.info ? r.info.memory : r; return m && (m.textures ?? m.texs) != null ? { tex: m.textures ?? m.texs, geo: m.geometries ?? m.geos } : null; })()', returnByValue: true }), sleep(5000).then(() => null)]);
    const v = g && g.result && g.result.value || {}; P.mem.push({ step, heapMB: Math.round(h.usedSize / 1048576), tex: v.tex ?? '?', geo: v.geo ?? '?' }); } catch (e) { /* the page is busy */ } };
  // a stuck page: pause it and name the frames it is stuck in
  const stuckAt = async () => { try {
    let hit = null; cdp.on('Debugger.paused', p => { hit = hit || p; }, s); await P.send('Debugger.enable'); await P.send('Debugger.pause');
    for (let i = 0; i < 40 && !hit; i++) await sleep(250); if (!hit) return '; could not pause it';
    const at = hit.callFrames.slice(0, 8).map(f => `${f.functionName || '(anonymous)'} ${f.url.split('/').pop()}:${f.location.lineNumber + 1}`).join(' < ');
    await P.send('Debugger.resume').catch(() => {}); return '; stuck in ' + at; } catch (e) { return '; ' + e.message; } };
  P.ev = async (expr, timeout = 60000) => {
    if (P.crashed) throw new Error('the page crashed' + P.memNote());
    let done = false, t = 0; // the crash watch and the time limit stop with the call, so nothing keeps Node alive afterwards
    const r = await Promise.race([P.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }), new Promise(res => { t = setTimeout(() => res({ timedOut: true }), timeout); }),
      (async () => { while (!P.crashed && !done) await sleep(250); return { crashed: true }; })()]).finally(() => { done = true; clearTimeout(t); });
    if (r.crashed) throw new Error('the page crashed' + P.memNote());
    if (r.timedOut) throw new Error('evaluate timed out (the page is stuck): ' + expr.slice(0, 80) + await stuckAt());
    if (r.exceptionDetails) throw new Error('page: ' + (r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text).split('\n')[0]);
    return r.result.value;
  };
  P.until = async (expr, ms, what, abort) => { const t0 = Date.now(); for (;;) { let v; try { v = await P.ev(expr, 15000); } catch (e) { v = false; } if (v) return v; const why = abort && abort(); if (why) throw new Error(why); if (Date.now() - t0 > ms) throw new Error(`timed out after ${Math.round(ms / 1000)} s: ${what || expr}`); await sleep(250); } };
  P.goto = async url => { const done = new Promise(r => cdp.on('Page.loadEventFired', r, s)); await P.send('Page.navigate', { url }); await Promise.race([done, sleep(45000)]); };
  // tap or click the centre of an element, through real input events (so an overlay that covers it fails the test)
  P.tap = async sel => {
    const box = await P.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
    if (!box) throw new Error('no element to tap: ' + sel);
    const hit = await P.ev(`(() => { const e = document.elementFromPoint(${box.x}, ${box.y}), t = document.querySelector(${JSON.stringify(sel)}); return !!e && (e === t || t.contains(e)); })()`);
    if (!hit) throw new Error('something covers ' + sel);
    if (prof.mobile) { const pt = [{ x: box.x, y: box.y }]; await P.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt }); await sleep(60); await P.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await P.send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 }); }
  };
  P.shot = async name => { if (!SHOTS || P.crashed) return; fs.mkdirSync(SHOTS, { recursive: true }); const { data } = await P.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };
  P.close = () => cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  return P;
}

// the frame rate (real frames, warp off) and the draw calls over a window of play
// the frame rate counts the browser's frames; tickExpr reads the game's own sim tick, so a game loop that died (an exception
// before its next requestAnimationFrame) shows as stuck even while the browser still paints
async function measure(P, secs, callsExpr, profileAs) {
  await P.ev('window.__smokeWarp = 1'); const tickExpr = P.tickExpr, k0 = tickExpr ? await P.ev(tickExpr).catch(() => null) : null;
  if (profileAs) { await P.send('Profiler.enable'); await P.send('Profiler.setSamplingInterval', { interval: 250 }); await P.send('Profiler.start'); }
  const f0 = await P.ev('window.__smokeFrames()'), t0 = Date.now(), calls = [], tris = [];
  while (Date.now() - t0 < secs * 1000) { await sleep(400); const c = await P.ev(callsExpr).catch(() => null); if (c && c.calls) { calls.push(c.calls); tris.push(c.tris); } }
  if (profileAs) { const { profile } = await P.send('Profiler.stop'); topCosts(profile, profileAs); }
  const k1 = tickExpr ? await P.ev(tickExpr).catch(() => null) : null; if (tickExpr && P.R) P.R.check('the game loop runs (the sim tick moves)', k1 != null && k0 != null && k1 !== k0, `tick ${k0} -> ${k1}`);
  const n = await P.ev('window.__smokeFrames()') - f0, fps = n / ((Date.now() - t0) / 1000), gaps = (await P.ev(`window.__smokeGaps(${n})`)).sort((a, b) => a - b);
  return { fps: Math.round(fps * 10) / 10, p95: gaps.length ? Math.round(gaps[Math.floor(gaps.length * 0.95)] * 10) / 10 : null, calls: median(calls), callsMax: calls.length ? Math.max(...calls) : null, tris: median(tris) };
}
// --profile: the functions with the most self time in a CPU profile of the play window (and the .cpuprofile in --shots)
function topCosts(prof, name) {
  const self = new Map(), byId = new Map(prof.nodes.map(n => [n.id, n])); let total = 0;
  prof.samples.forEach((id, i) => { const dt = prof.timeDeltas[i] || 0, n = byId.get(id), f = n.callFrame; total += dt;
    const key = `${f.functionName || '(anonymous)'} ${f.url ? f.url.split('/').pop() + ':' + (f.lineNumber + 1) : ''}`.trim(); self.set(key, (self.get(key) || 0) + dt); });
  const top = [...self].filter(([k]) => !/^\((idle|program)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const busy = total - (self.get('(idle)') || 0);
  console.log(`  profile ${name}: main thread busy ${Math.round(busy / total * 100)}% of the window; top self time:`);
  for (const [k, v] of top) console.log(`        ${(v / total * 100).toFixed(1).padStart(5)}%  ${k}`);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, `${name}.cpuprofile`), JSON.stringify(prof)); }
}
const perfLine = m => `${m.fps} fps (95% of frames within ${m.p95} ms), ${m.calls ?? '?'} draw calls (max ${m.callsMax ?? '?'}), ${m.tris != null ? Math.round(m.tris / 1000) + 'k' : '?'} triangles`;

// ---------- Scout Smash ----------
const smashOn = id => `(() => { const m = document.getElementById('menu'), s = document.getElementById('${id}'); return !!m && !m.classList.contains('hide') && !!s && s.classList.contains('on'); })()`; // a screen counts only while the menu shows
const SMASH_STATS = 'window.SmashR3 && window.SmashR3.ready && (() => { const s = window.SmashR3.stats(); return { calls: s.calls, tris: s.tris }; })()';
async function smash(P, url, R, name) {
  P.tickExpr = 'window.__smash && window.__smash.S ? window.__smash.S.tick + ":" + window.__smash.pointNo : null'; P.R = R;
  await swStamp(url, R);
  await P.goto(url);
  await P.until('window.__smash && window.SmashR3 && (window.SmashR3.ready || window.SmashR3.failed)', 90000, '3D renderer ready',
    () => P.warns.find(w => /3D renderer not loaded/.test(w)) && `3D renderer did not load (the game fell back to 2D): ${P.warns.find(w => /3D renderer not loaded/.test(w))}${P.net.length ? '; ' + P.net[0] : ''}`);
  R.check('3D renderer ready', await P.ev('window.SmashR3.ready === true'), await P.ev('String(window.SmashR3.error || "")'));
  R.check('title screen renders', await P.until(`(() => { const m = document.getElementById('menu'), t = document.getElementById('s-title'); return !!m && !m.classList.contains('hide') && !!t && t.classList.contains('on') && !!t.querySelector('[data-play]') && t.querySelector('[data-play]').getBoundingClientRect().height > 0; })()`, 20000, 'title').catch(() => false));
  R.info('touch mode', await P.ev('window.__smash.touch'));
  await sleep(1500); await P.shot(`${name}-title`);
  R.perf('title (attract rally)', await measure(P, 4, SMASH_STATS)); await P.sample('title');

  // the ranked daily: the title's Play button, the game's bot on Scout's side (its inputs go in the input log, as a player's do)
  const store = `JSON.parse(localStorage.getItem('mms.daily.smash') || '{}')`;
  await P.ev(`(() => { const Sim = window.SmashSim, G = window.__smash, step0 = Sim.step, rand = Sim.rng(11);
    Sim.step = S => { if (window.__smokeBot && S === G.S && !G.attract && !G.paused) for (const e of Sim.bot(S, { rand, noiseMs: 12, read: true })) G.queue.push(e); return step0(S); }; })()`);
  await P.tap('#s-title [data-play]');
  await P.until('window.__smash.cur.mode === "daily" && !!window.__smash.cur.daily', 10000, 'daily starts');
  const d = await P.ev('({ ...window.__smash.cur.daily })');
  R.check('first daily of the day is ranked', d.practice === false, JSON.stringify(d));
  await P.ev('window.__smokeBot = true; window.__smokeWarp = 6');
  await P.until('window.__smash.pointNo >= 2', 60000, 'daily plays');
  await P.shot(`${name}-daily-play`);
  await P.until(smashOn('s-mresult'), 300000, 'daily result screen');
  await P.ev('window.__smokeWarp = 1');
  const rec = await P.ev(`${store}[${JSON.stringify(d.key)}] || null`), live = await P.ev(`localStorage.getItem('mms.live.smash')`);
  R.check('ranked daily saves a record', !!rec && !rec.abandoned && Array.isArray(rec.score), rec ? `${rec.won ? 'won' : 'lost'} ${rec.score.join('-')}, ${rec.log.length} points` : 'no record');
  R.check('no open ranked go after the result', !live || live === 'null', live);
  await sleep(800); await P.shot(`${name}-daily-result`); await P.sample('daily');

  // the practice replay from the result card: it plays, and the record stays as it was
  await P.tap('#s-mresult [data-again]');
  await P.until('window.__smash.cur.mode === "daily" && window.__smash.cur.daily && window.__smash.cur.daily.practice === true && !window.__smash.resultShown', 10000, 'practice replay starts');
  await P.ev('window.__smokeWarp = 6');
  await P.until(smashOn('s-mresult'), 300000, 'practice replay result');
  await P.ev('window.__smokeWarp = 1; window.__smokeBot = false');
  const rec2 = await P.ev(`${store}[${JSON.stringify(d.key)}] || null`);
  // the Daily's length is the rule of its day (core/games.js dailyRules: first to 5, 7 or 10, or 7 from 2-4 down): the winner needs at least
  // the rule's points less the start of the better side
  R.check('practice replay plays to the end', await P.ev(`(() => { const G = window.__smash, R = window.MMStudiosGames.today('smash', ${JSON.stringify(d.key)}).rule || { to: 7 }, need = R.to - Math.max(...(R.start || [0, 0]));
    return G.over && G.match.winner != null && G.match.log.length >= need; })()`), await P.ev('window.__smash.match.points.join("-") + " (" + (window.MMStudiosGames.today("smash", ' + JSON.stringify(d.key) + ').rule || {}).id + ")"'));
  R.check('practice replay leaves the record alone', JSON.stringify(rec2) === JSON.stringify(rec));
  await P.sample('replay');
  R.check('practice replay result says practice', await P.ev(`/practice/i.test(document.getElementById('s-mresult').textContent)`));

  // a match at real speed with the game's own demo bot: points get played, and the frame rate and draw calls are measured
  await P.ev(`(() => { const G = window.__smash; G.demo = true; G.api.startMatch({ mode: 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format }); })()`);
  await sleep(1500);
  R.perf(`match play (${await P.ev('window.__smash.cur.surface')})`, await measure(P, 8, SMASH_STATS, flag('profile') && `${name}-match`));
  await P.shot(`${name}-match`);
  await P.ev('window.__smokeWarp = 4');
  const pts = await P.until('window.__smash.pointNo >= 6 && window.__smash.pointNo', 120000, 'bot plays points').catch(() => 0);
  await P.ev('window.__smokeWarp = 1');
  R.check('the bot plays several points', pts >= 6, `${pts ? pts - 1 : 0} points finished`); await P.sample('match');

  if (flag('venues')) for (const sf of await P.ev('Object.keys(window.SMASH_CFG.surfaces)')) {
    await P.ev(`(() => { const G = window.__smash; G.demo = true; G.api.startMatch({ mode: 'match', opp: G.sel.opp, surface: ${JSON.stringify(sf)}, format: G.sel.format }); })()`);
    await sleep(3000); R.perf(`venue ${sf}`, await measure(P, 6, SMASH_STATS)); await P.shot(`${name}-venue-${sf}`); await P.sample(sf);
  }
  await serviceWorker(P, url, R, true);
}

// ---------- Scout Sixes ----------
const SIXES_STATS = 'window.__r3info && window.__r3info()';
async function sixes(P, url, R, name) {
  P.tickExpr = 'window.__G && window.__G.S ? window.__G.S.tick + ":" + (window.__G.log || "").length : null'; P.R = R;
  await swStamp(url, R);
  await P.goto(url);
  await P.until('window.__scoutMenu && window.__G && window.__G.S && window.__sceneReady', 90000, 'game loaded');
  await P.until('window.SCOUT_3D_READY && window.__sceneReady()', 120000, '3D scene ready').then(() => R.check('3D renderer ready', true), e => R.check('3D renderer ready', false, e.message));
  R.check('title screen renders', await P.until(`window.__scoutMenu.state.screen === 'title' && (() => { const b = document.querySelector('[data-play]'); return !!b && b.getBoundingClientRect().height > 0; })()`, 20000, 'title').catch(() => false), await P.ev('window.__scoutMenu.state.screen'));
  await sleep(1500); await P.shot(`${name}-title`);
  R.perf('title (demo innings)', await measure(P, 4, SIXES_STATS)); await P.sample('title');

  // the ranked daily from the title: no swings (every ball is left), so the innings runs to its end on its own
  const store = `JSON.parse(localStorage.getItem('mms.daily.sixes') || '{}')`, key = await P.ev('window.__scoutMenu.today().key');
  await P.tap('[data-play]');
  await P.until(`window.__scoutMenu.state.screen === 'play' && window.__G.mode === 'daily'`, 15000, 'daily starts');
  R.check('first daily of the day is ranked', await P.ev('window.__G.ranked === true'), await P.ev('JSON.stringify(window.__G.dailyCur)'));
  const playOut = async what => { await P.ev('window.__smokeWarp = 4'); const t0 = Date.now();
    while (await P.ev(`window.__scoutMenu.state.screen`) === 'play') { if (Date.now() - t0 > 300000) throw new Error('timed out: ' + what); await P.ev('window.__newBall && window.__newBall()'); await sleep(400); }
    await P.ev('window.__smokeWarp = 1'); return P.ev('window.__scoutMenu.state.screen'); };
  await sleep(1500); await P.shot(`${name}-daily-play`);
  R.check('daily innings ends on the result screen', await playOut('daily') === 'result');
  await P.until(`!!document.querySelector('#ss-core-result [data-again]')`, 10000, 'core result card').catch(() => false);
  const rec = await P.ev(`${store}[${JSON.stringify(key)}] || null`), live = await P.ev(`localStorage.getItem('mms.live.sixes')`);
  R.check('ranked daily saves a record', !!rec && !rec.abandoned, rec ? `${rec.runs}/${rec.wkts} off ${rec.balls} balls` : 'no record');
  R.check('no open ranked go after the result', !live || live === 'null', live);
  await sleep(800); await P.shot(`${name}-daily-result`);
  await P.tap('#ss-core-result [data-again]');
  await P.until(`window.__scoutMenu.state.screen === 'play' && window.__G.mode === 'daily'`, 15000, 'practice replay starts');
  R.check('replay is practice', await P.ev('window.__G.ranked === false && !!window.__G.dailyCur && window.__G.dailyCur.practice === true'));
  await playOut('practice replay');
  const rec2 = await P.ev(`${store}[${JSON.stringify(key)}] || null`);
  R.check('practice replay leaves the record alone', JSON.stringify(rec2) === JSON.stringify(rec)); await P.sample('daily and replay');
  await serviceWorker(P, url, R, false);

  // a free innings with the game's own demo bot batting (?demo skips the menus): balls get bowled and hit
  const u = new URL(url); u.searchParams.set('demo', '');
  await P.goto(u.toString().replace('demo=', 'demo'));
  await P.until('window.__G && window.__G.S && window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady()', 120000, 'demo innings ready');
  await sleep(1500);
  const b0 = await P.ev('(window.__G.log || "").length');
  R.perf(`innings play (${await P.ev('window.__G.venue')})`, await measure(P, 8, SIXES_STATS, flag('profile') && `${name}-innings`));
  await P.shot(`${name}-innings`);
  await P.ev('window.__smokeWarp = 3');
  const balls = await P.until(`((window.__G.log || '').length - ${b0}) >= 3 && ((window.__G.log || '').length - ${b0})`, 120000, 'demo bot faces balls').catch(() => 0);
  await P.ev('window.__smokeWarp = 1');
  R.check('the bot plays several balls', balls >= 3, `${balls} balls`);
  if (flag('venues')) for (const v of await P.ev('Object.keys(window.__getC().venues || {})')) {
    await P.ev(`window.__scoutMenu.state.venue = ${JSON.stringify(v)}; window.__scoutMenu.state.mode = ${JSON.stringify(v === 'nets' ? 'nets' : 'ranked')}; window.__scoutMenu.startGame({ venue: ${JSON.stringify(v)} })`);
    await P.until('window.__sceneReady()', 60000, 'venue ' + v).catch(() => false); await sleep(2500);
    R.perf(`venue ${v}`, await measure(P, 6, SIXES_STATS)); await P.shot(`${name}-venue-${v}`); await P.sample(v);
  }
}

// the build stamps sw.js with the commit (smash/tools/build_playtest.sh); an unstamped sw.js never clears old caches. Fetched from Node, so a game without one adds no 404
async function swStamp(url, R) {
  const res = await fetch(new URL('sw.js', url), { cache: 'no-store' }).catch(() => null);
  if (res && res.ok) { const v = ((await res.text()).match(/const VERSION = '([^']*)'/) || [])[1];
    R.check('sw.js is stamped with the commit', !!v && !/-dev$/.test(v), v ? `VERSION = '${v}'` : 'no VERSION line'); }
}
async function serviceWorker(P, url, R, required) {
  if (!url.startsWith('https:')) { R.info('service worker', 'not checked (not https)'); return; }
  const sw = await P.until(`navigator.serviceWorker.getRegistration().then(r => r && (r.active || r.waiting || r.installing) ? (r.active ? 'active' : 'installing') : false)`, 15000, 'service worker').catch(() => false);
  if (required) R.check('service worker registers', !!sw, sw || 'none'); else if (sw) R.info('service worker', sw); else R.warn('no service worker in this game (an installed home-screen copy cannot start offline)');
}

// ---------- run ----------
function results(label) {
  const R = { label, fails: 0, rows: [] };
  R.check = (what, ok, note) => { if (!ok) R.fails++; R.rows.push(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}${note != null && note !== '' ? ` (${note})` : ''}`); console.log(R.rows[R.rows.length - 1]); return ok; };
  R.perf = (what, m) => { R.rows.push(`  perf  ${what}: ${perfLine(m)}`); console.log(R.rows[R.rows.length - 1]); (R.perfs = R.perfs || []).push({ what, ...m }); };
  R.info = (what, v) => { R.rows.push(`  info  ${what}: ${v}`); console.log(R.rows[R.rows.length - 1]); };
  R.warn = what => { R.rows.push(`  warn  ${what}`); console.log(R.rows[R.rows.length - 1]); };
  return R;
}
export { launch, openPage, measure, perfLine, results, sleep };
const only = opt('only'), all = [];
async function main() {
  const { cdp, kill } = await launch();
  const stop = () => { cdp.close(); kill(); };
  process.on('SIGINT', () => { stop(); process.exit(130); });
  try {
    for (const url of urls) for (const [pname, prof] of Object.entries(PROFILES)) {
      if (only && only !== pname) continue;
      const game = opt('game') || (/sixes/i.test(url) ? 'sixes' : 'smash'), R = results(`${game} ${pname} ${url}`); all.push(R);
      console.log(`\n${R.label}${prof.cpu > 1 ? ` (CPU ${prof.cpu}x slower)` : ''}`);
      const P = await openPage(cdp, prof), t0 = Date.now();
      R.info('CPU probe', `${await P.ev('(() => { const t = performance.now(); let x = 0; for (let i = 0; i < 2e7; i++) x += i % 7; return Math.round(performance.now() - t) + " ms for a fixed loop" + (x < 0 ? "" : ""); })()')}`);
      try { await (game === 'sixes' ? sixes : smash)(P, url, R, `${game}-${pname}`); }
      catch (e) { R.check('flow completes', false, e.message); await P.shot(`${game}-${pname}-failure`).catch(() => {}); }
      const nets = [...new Set(P.net)].filter(e => !ALLOW || !ALLOW.test(e));
      R.check('every request loads (no 404 or failed request)', !nets.length, nets.length ? `${nets.length}: ${nets.slice(0, 6).join(' || ')}` : '');
      const errs = P.errors.filter(e => !ALLOW || !ALLOW.test(e));
      R.check('no console errors', !errs.length, errs.length ? `${errs.length}: ${[...new Set(errs)].slice(0, 6).join(' || ')}` : '');
      if (P.interventions.length) R.warn(`browser interventions (blocked browser calls, not script errors): ${P.interventions.length}: ${[...new Set(P.interventions)].slice(0, 2).join(' || ')}`);
      if (P.warns.length) R.info('console warnings', `${P.warns.length}: ${[...new Set(P.warns)].slice(0, 3).join(' || ').slice(0, 300)}`);
      if (P.mem.length) R.info('memory', P.memNote().slice(2));
      R.info('time', `${Math.round((Date.now() - t0) / 1000)} s`);
      await P.close();
    }
  } finally { stop(); }
  const failed = all.filter(r => r.fails);
  console.log(`\n${failed.length ? 'FAILED' : 'PASSED'}: ${all.length - failed.length} of ${all.length} runs passed${failed.length ? ' (' + failed.map(r => r.label).join('; ') + ')' : ''}`);
  process.exit(failed.length ? 1 : 0);
}
if (MAIN) await main();
