// Full-page screenshot of a page with headless Chrome (Node 22+, no packages). Waits for window.__ready, then a settle time.
//   node shot.mjs <url> <out.png> [width=1400] [settleMs=3000]
import { HEADLESS } from '../../../tools/chrome.cjs'; // --headless=new --mute-audio: no test plays sound
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, width = '1400', settle = '3000'] = process.argv.slice(2);
const PORT = 9349;   // not 9333: other sessions on this machine use that port
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [...HEADLESS, `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'kit-shot-'))}`,
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const wait = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
(async () => {
  let wsUrl; for (let i = 0; i < 50 && !wsUrl; i++) { try { const t = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); wsUrl = (t.find(x => x.type === 'page') || {}).webSocketDebuggerUrl; } catch {} if (!wsUrl) await sleep(200); }
  ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); } });
  const errors = []; await send('Runtime.enable'); ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
  await send('Emulation.setDeviceMetricsOverride', { width: +width, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  for (let i = 0; i < 150; i++) { const r = await send('Runtime.evaluate', { expression: '!!window.__ready', returnByValue: true }); if (r.result.value) break; await sleep(200); }
  await sleep(+settle);
  const { contentSize } = await send('Page.getLayoutMetrics');
  await send('Emulation.setDeviceMetricsOverride', { width: +width, height: Math.ceil(contentSize.height), deviceScaleFactor: 1, mobile: false }); await sleep(800);
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  const st = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__stats || null)', returnByValue: true });
  console.log(JSON.stringify({ out, height: Math.ceil(contentSize.height), errors: errors.slice(0, 5), stats: JSON.parse(st.result.value) }));
  chrome.kill(); process.exit(0);
})().catch(e => { console.error(e); chrome.kill(); process.exit(1); });
