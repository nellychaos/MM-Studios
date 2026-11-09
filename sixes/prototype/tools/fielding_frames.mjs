// Scout Sixes fielding lab, the drawn side (FIELDING.md). In a throwaway headless Chrome on the game's own page and renderer it plays
// real balls (drives into the ring, a run called on some), records every drawn fielder each frame (position, heading, the clip and the
// speed it is timed to) and saves frame strips: the game's own camera, frozen (C.timeScale 0) at fixed times after the hit.
// It measures what the eye sees: a body facing one way while it moves another (side-steps and backward runs), the turn rate of the
// drawn heading, the drawn top speed against the clip's own pace. Read only; it serves the worktree itself on a free port.
//   node sixes/prototype/tools/fielding_frames.mjs <outDir> [--balls 24] [--venue english] [--bowler trundler] [--strips 3]
import { HEADLESS } from '../../../tools/chrome.cjs'; // --headless=new --mute-audio: no test plays sound
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), out = resolve(args[0] || '.'), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BALLS = +arg('--balls', 24), VENUE = arg('--venue', 'english'), BOWLER = arg('--bowler', 'trundler'), STRIPS = +arg('--strips', 3);
const ROOT = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, ''), CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json' };
const srv = createServer((q, s) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.startsWith('/api/')) { s.statusCode = 404; return s.end(); }
  let f = join(ROOT, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!f.startsWith(ROOT) || !existsSync(f)) { s.statusCode = 404; return s.end(); }
  s.setHeader('content-type', TYPES[extname(f)] || 'application/octet-stream'); s.end(readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/sixes/prototype/index.html?debug`;

// the page: plays the balls, records the drawn team each frame, and asks node for a screenshot at the strip times (frozen clock)
const JS = `(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => requestAnimationFrame(r));
  for (let i = 0; i < 800 && !(window.__scoutMenu && window.__G && window.__G.S && window.__fieldDir && window.ScoutSim); i++) await w(25);
  const G = window.__G, M = window.__scoutMenu, send = window.__sixesSend, Sim = window.ScoutSim, FD = window.__fieldDir, res = [];
  M.startGame({ mode: 'free', venue: '${VENUE}', attack: ['${BOWLER}'], tier: 'advanced' }); await w(900);
  const gaps = [[0.55, -0.85], [-0.5, -0.85], [0.8, -0.55], [-0.8, -0.5], [0.4, -0.9], [0.25, -0.95], [0.1, -1], [-0.7, -0.6]]; let strips = 0;
  for (let b = 0; b < ${BALLS}; b++) { const [ax, ay] = gaps[b % gaps.length], run = b % 2 === 0;
    for (let i = 0; i < 3000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
    const S = G.S, C = window.__getC(); send({ type: 'hips', hx: 1, hz: 0, open: 0 }); const pr = Sim.predict(S.C, G.seedNow, G.bwNow, 'front', 1, { ax, ay, speed: 0.75 });
    const tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(S.C, 0.75, S.bat.kit) * S.C.hz) : S.releaseTick + 100; let called = false;
    const rec = [], want = strips < ${STRIPS} ? [0.3, 0.6, 0.9, 1.2, 1.6, 2.1, 2.7, 3.4] : [], shots = []; let tHit0 = null, t0 = performance.now();
    while (performance.now() - t0 < 16000) { if (G.S !== S) break; if (!S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax, ay, speed: 0.75 });
      if (run && S.hit && !called) { called = true; send({ type: 'run', call: 'go' }); }
      await frame(); if (!S.hit) continue; if (tHit0 === null) tHit0 = performance.now();
      const P = FD.plan, tS = S.phase === 'done' ? (P ? P.finishTick / S.C.hz : S.tick / S.C.hz) + (window.__FIELD_POST || 0) : S.tick / S.C.hz, tv = tS - S.hit.tick / S.C.hz;
      rec.push({ tv: +tv.toFixed(3), f: FD.team.map(f => [+f.group.position.x.toFixed(3), +f.group.position.y.toFixed(3), +f.heading.toFixed(4), f.pose ? f.pose._kind : null, f.pose && f.pose._speed != null ? +f.pose._speed.toFixed(2) : null, f.group.visible ? 1 : 0, f.rig ? f.rig.cur : null]), bw: (window.__bowlerDir && window.__bowlerDir.f && window.__bowlerDir.f.rig) ? window.__bowlerDir.f.rig.cur : null }); // [6] the rig's clip; bw the bowler's
      if (want.length && tv >= want[0] && P && P.actor > 0) { const C2 = window.__getC(), ts = C2.timeScale; C2.timeScale = 0; await frame(); await frame(); window.__shotReq = 'b' + b + '_t' + want[0].toFixed(1); while (window.__shotReq) await w(30); C2.timeScale = ts; shots.push(want.shift()); }
      if (S.phase === 'done' && tv > 4.5) break; }
    if (shots.length) strips++;
    const P = FD.plan; res.push({ b, how: S.result && S.result.how, actor: P ? P.actor : -1, kind: P ? P.kind : null, roles: P ? P.roles : null, names: S.fielders.map(f => f.n), hz: S.C.hz, shots, rec });
    window.__newBall && window.__newBall(); await w(300); }
  window.__labDone = res; return res.length; })()`;

const prof = mkdtempSync(join(tmpdir(), 'sixes-field-')), chrome = spawn(CHROME, [...HEADLESS, '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
try {
  let port = 0, wsUrl = null; for (let i = 0; i < 60 && !wsUrl; i++) { try { port = port || +readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; const t = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = t.find(x => x.type === 'page'); if (p) wsUrl = p.webSocketDebuggerUrl; } catch { } await sleep(250); }
  const ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0; const wait = new Map();
  const logs = []; ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + JSON.stringify(m.params.exceptionDetails).slice(0, 300)); if (m.method === 'Network.loadingFailed' || (m.method === 'Network.responseReceived' && m.params.response.status >= 400)) logs.push('NET ' + (m.params.response ? m.params.response.status + ' ' + m.params.response.url : m.params.errorText)); if (m.id && wait.has(m.id)) { const x = wait.get(m.id); wait.delete(m.id); m.error ? x.rej(new Error(m.error.message)) : x.res(m.result); } });
  const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  await cdp('Runtime.enable'); await cdp('Network.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.enable'); await cdp('Page.navigate', { url }); await sleep(7000);
  const run = cdp('Runtime.evaluate', { expression: JS, awaitPromise: true, returnByValue: true, timeout: 900000 });
  let done = false; run.then(() => { done = true; }, () => { done = true; });
  while (!done) { const r = await cdp('Runtime.evaluate', { expression: 'window.__shotReq || null', returnByValue: true }); const name = r.result.value;
    if (name) { const s = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 72 }); writeFileSync(join(out, name + '.jpg'), Buffer.from(s.data, 'base64')); await cdp('Runtime.evaluate', { expression: 'window.__shotReq = null' }); }
    await sleep(40); }
  const r = await run; if (r.exceptionDetails) console.log(logs.slice(0, 30).join('\n')); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  const balls = (await cdp('Runtime.evaluate', { expression: 'window.__labDone', returnByValue: true })).result.value;
  writeFileSync(join(out, 'frames.json'), JSON.stringify(balls));
  // the drawn chaser: heading against direction of travel (side-step / backward), drawn turn rate, drawn top speed
  const DEG = 180 / Math.PI, dif = (a, b) => { let d = a - b; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) * DEG; }, all = { off: [], back: 0, side: 0, mov: 0, turn: [], vmax: [], slip: [] };
  for (const B of balls) { const i = B.actor; if (!(i > 0)) continue; let vmax = 0;
    for (let k = 2; k < B.rec.length; k++) { const a = B.rec[k - 2], c = B.rec[k], dt = c.tv - a.tv; if (dt <= 0.005 || !a.f[i][5]) continue;
      const dx = c.f[i][0] - a.f[i][0], dy = c.f[i][1] - a.f[i][1], v = Math.hypot(dx, dy) / dt; vmax = Math.max(vmax, v);
      if (v > 1.5 && c.f[i][3] === 'run') { const mv = Math.atan2(dy, dx), hd = c.f[i][2], d = dif(mv, hd); all.mov++; all.off.push(d); if (d > 120) all.back++; else if (d > 45) all.side++; if (c.f[i][4]) all.slip.push(v / c.f[i][4]); }
      all.turn.push(dif(c.f[i][2], a.f[i][2]) / dt); }
    all.vmax.push(vmax); }
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.floor(p * (s.length - 1))].toFixed(2) : null; };
  const sum = { balls: balls.length, hows: balls.map(b => b.how), runFrames: all.mov, bodyVsTravelDegP50: q(all.off, 0.5), p90: q(all.off, 0.9), sideStepShare: +(all.side / Math.max(1, all.mov)).toFixed(3), backwardShare: +(all.back / Math.max(1, all.mov)).toFixed(3),
    drawnTurnDegSP50: q(all.turn, 0.5), p95: q(all.turn, 0.95), drawnVmaxP50: q(all.vmax, 0.5), groundOverClipP50: q(all.slip, 0.5), groundOverClipP90: q(all.slip, 0.9) };
  sum.clips = balls.reduce((a, B) => { for (const r of B.rec) { for (const f of r.f) if (f[6]) a[f[6]] = (a[f[6]] || 0) + 1; if (r.bw) a['bowler:' + r.bw] = (a['bowler:' + r.bw] || 0) + 1; } return a; }, {}); // every clip drawn, in frames
  writeFileSync(join(out, 'frames_summary.json'), JSON.stringify(sum, null, 1)); console.log(JSON.stringify(sum, null, 1));
} finally { chrome.kill(); srv.close(); }
