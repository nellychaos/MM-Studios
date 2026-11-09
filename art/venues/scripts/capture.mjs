// MM Studios venues: headless capture of game frames, for the style explorations, the reference renders and the budget checks.
// Drives Google Chrome over the DevTools protocol (Node 22+, no packages). The page must have the venue preview hooks:
// window.__grab (set by the preview renderer) and a POST /__shot/<name> sink on the same server.
//   node capture.mjs <baseUrl> <jobs.json>
// jobs.json: [{ "name": "A_follow.png", "query": "vstyle=falloff", "cam": 1, "surface": "grass", "device": "desktop" | "phone", "stats": true,
//   "shotDir": dir (Page.captureScreenshot instead of the page hook), "pre": an expression run before the capture }]
import { HEADLESS } from '../../../tools/chrome.cjs'; // --headless=new --mute-audio: no test plays sound
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [base, jobsFile] = process.argv.slice(2);
const jobs = JSON.parse(readFileSync(jobsFile, 'utf8'));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', PORT = 9347;   // not 9333: other sessions on this machine use that port
const chrome = spawn(CHROME, [...HEADLESS, `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'venues-cap-'))}`,
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const wait = new Map();
async function connect() {
  for (let i = 0; i < 50; i++) { try { const t = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = t.find(x => x.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {} await sleep(200); }
  throw new Error('chrome did not start');
}
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr, timeout = 60000) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };

const CAP = `window.__cap = async (name, cam, surf, settle) => {
  const G = __smash; for (let i = 0; i < 100 && !(window.SmashR3 && SmashR3.ready); i++) await new Promise(r => setTimeout(r, 200));
  if (!window.SmashR3 || !SmashR3.ready) return 'renderer not ready: ' + (window.SmashR3 && SmashR3.error);
  G.cur.surface = surf; document.getElementById('menu').classList.add('hide'); for (const id of ['cv','hudb','toast']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
  G.cam = cam; G.paused = false; await new Promise(r => setTimeout(r, settle || 2500));
  for (let i = 0; i < 400; i++) { const S = G.S, B = S && S.ball; if (B && S.phase === 'play' && B.z > 0.7 && B.y > -7 && B.y < 7) break; await new Promise(r => setTimeout(r, 25)); }
  let blob = { size: 0 };
  if (!window.__screenshotOnly) { blob = await new Promise(r => { window.__grab = r; }); await fetch('/__shot/' + name, { method: 'POST', body: blob }); }
  // frame time over 2 s (headless numbers are indicative only)
  const t0 = performance.now(); let n = 0; await new Promise(r => { const f = () => { n++; if (performance.now() - t0 > 2000) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  return { name, bytes: blob.size, fps: Math.round(n / ((performance.now() - t0) / 1000)), stats: SmashR3.stats() };
};`;

(async () => {
  ws = new WebSocket(await connect());
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); } });
  await send('Page.enable'); await send('Runtime.enable');
  const out = [];
  for (const j of jobs) {
    const phone = j.device === 'phone';
    await send('Emulation.setDeviceMetricsOverride', phone ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: j.w || 1280, height: j.h || 720, deviceScaleFactor: j.dpr || 1.5, mobile: false });
    await send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: phone ? 'coarse' : 'fine' }] }).catch(() => {});
    if (j.expr) {                                                            // any other page with its own capture hook (the Sixes reference)
      await send('Page.navigate', { url: `${j.url || base}?${j.query || ''}` }); await sleep(4000);
      try { const r = await evaluate(j.expr, 90000);
        if (j.shotDir) { await sleep(j.settle || 2500); const shot = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(j.shotDir, j.name), Buffer.from(shot.data, 'base64')); }
        out.push(r); console.log(JSON.stringify(r)); } catch (e) { console.log('FAIL', j.name, e.message); }
      continue;
    }
    await send('Page.navigate', { url: `${base}?${j.query || ''}` }); await sleep(2500);
    await evaluate(`localStorage.setItem('sm_r3', '1'); localStorage.setItem('sm_seen_new', '1'); true`);
    await send('Page.navigate', { url: `${base}?${j.query || ''}` }); await sleep(2500);
    await evaluate(CAP);
    if (j.pre) await evaluate(j.pre);                                         // e.g. a config patch for a venue the game does not list yet
    // j.shotDir: no page hook; the frame is taken with Page.captureScreenshot once the ball is in the air (HUD hidden)
    if (j.shotDir) await evaluate('window.__screenshotOnly = true; true');
    try { const r = await evaluate(`__cap(${JSON.stringify(j.name)}, ${j.cam ?? 1}, ${JSON.stringify(j.surface || 'grass')}, ${j.settle || 2500})`, 90000);
      if (j.shotDir) { const shot = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(j.shotDir, j.name), Buffer.from(shot.data, 'base64')); }
      out.push(r); console.log(JSON.stringify(r)); }
    catch (e) { console.log('FAIL', j.name, e.message); }
  }
  chrome.kill(); process.exit(0);
})().catch(e => { console.error(e); chrome.kill(); process.exit(1); });
