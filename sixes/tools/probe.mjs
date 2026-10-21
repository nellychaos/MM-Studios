// Scout Sixes: a headless Chrome probe for the 3D renderer. Opens a page, waits, then reports the frame rate over 2 s, the renderer
// budget (draw calls, triangles, venue textures) and saves a screenshot. Node 22+, no packages. Headless numbers are indicative only.
//   node tools/probe.mjs <url> [out.png] [phone] [waitMs] [evalBeforeShot]
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out = '', device = 'desktop', waitMs = '6000', pre = ''] = process.argv.slice(2);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', PORT = 9361; // 9333 and 9347 are used by other sessions
const phone = device === 'phone', W = phone ? 390 : 1280, H = phone ? 844 : 720;
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'sixes-probe-'))}`,
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const wait = new Map(), logs = [];
async function connect() {
  for (let i = 0; i < 50; i++) { try { const t = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = t.find(x => x.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {} await sleep(200); }
  throw new Error('chrome did not start');
}
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000 }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
(async () => {
  try {
    ws = new WebSocket(await connect());
    await new Promise(r => ws.addEventListener('open', r));
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); }
      if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION ' + JSON.stringify(m.params.exceptionDetails).slice(0, 300));
      if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) logs.push(m.params.type + ' ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300)); });
    await send('Runtime.enable');
    if (phone) await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 3, mobile: true }), await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    else await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await send('Page.enable'); await send('Page.navigate', { url }); await sleep(+waitMs);
    const preOut = pre ? await evaluate(pre) : undefined;
    const res = await evaluate(`(async () => { const t0 = performance.now(); let n = 0; await new Promise(r => { const f = () => { n++; if (performance.now() - t0 > 2000) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const R = window.SixesR3; return { fps: Math.round(n / ((performance.now() - t0) / 1000)), ready: R && R.ready, error: R && R.error, stats: R && R.ready ? R.stats() : null, phase: window.__G && window.__G.S.phase, ball: window.__G && window.__G.ball }; })()`);
    if (out) { const shot = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(out, Buffer.from(shot.data, 'base64')); res.shot = out; }
    console.log(JSON.stringify({ ...res, pre: preOut, logs }, null, 1));
  } catch (e) { console.error('probe failed:', e.message, logs); process.exitCode = 1; }
  finally { chrome.kill(); }
})();
