// Mechanics bench: a static server for the repo and a throwaway headless Chrome over the DevTools protocol (no npm packages).
// Chrome safety (the house rule): Chrome picks its own free port (--remote-debugging-port=0, read back from DevToolsActivePort in a
// new temp profile); the tool checks that the browser it reached is that one (one page, at about:blank) before it sends anything,
// and kills that Chrome and deletes the profile at the end. It never connects to a browser it did not start.
import { HEADLESS } from '../chrome.cjs'; // --headless=new --mute-audio: no test plays sound
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

// serve `root` on a free port of 127.0.0.1; returns { url, close }
export function serve(root, overrides = {}) {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
      if (overrides[u] != null) { r.writeHead(200, { 'content-type': TYPES[path.extname(u)] || 'text/plain', 'cache-control': 'no-store' }); r.end(overrides[u]); return; }
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
    });
    srv.listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}`, close: () => { srv.closeAllConnections(); srv.close(); } }));
  });
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.wait = new Map(); this.subs = []; ws.onmessage = m => this.msg(JSON.parse(m.data)); }
  msg(d) {
    if (d.id && this.wait.has(d.id)) { const { res, rej, method } = this.wait.get(d.id); this.wait.delete(d.id); d.error ? rej(new Error(`${method}: ${d.error.message}`)) : res(d.result); return; }
    for (const s of this.subs) if (s.method === d.method && (!s.session || s.session === d.sessionId)) s.fn(d.params);
  }
  send(method, params = {}, sessionId) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); return new Promise((res, rej) => this.wait.set(id, { res, rej, method })); }
  on(method, fn, session) { this.subs.push({ method, fn, session }); }
}

export async function launch({ args = [] } = {}) { // args: extra Chrome switches (tools/regress/hooks_check.mjs maps a live-like host name)
  const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  if (!CHROME) throw new Error('Chrome not found (set CHROME)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mms-mech-'));
  const proc = spawn(CHROME, [...HEADLESS, '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--enable-unsafe-swiftshader',
    '--use-angle=metal', ...args, 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { proc.kill('SIGKILL'); } catch (e) { /* gone */ } try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* in use */ } };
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
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const errors = [];
  cdp.on('Runtime.exceptionThrown', p => errors.push(String((p.exceptionDetails.exception || {}).description || p.exceptionDetails.text).split('\n')[0]), s);
  cdp.on('Runtime.consoleAPICalled', p => { if (p.type === 'error') errors.push(p.args.map(a => a.value ?? a.description).join(' ')); if (p.type === 'log' && process.env.MECH_LOG) console.log('[page]', p.args.map(a => a.value ?? a.description).join(' ')); }, s);
  await cdp.send('Runtime.enable', {}, s); await cdp.send('Page.enable', {}, s);
  const page = {
    errors,
    send: (method, params = {}) => cdp.send(method, params, s), // a raw DevTools call on this page (device emulation, as tools/smoke.mjs does)
    shot: async file => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }, s); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); },
    size: (width, height) => cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, s),
    goto: async url => { await cdp.send('Page.navigate', { url }, s); for (let i = 0; i < 300; i++) { const r = await page.eval('document.readyState'); if (r === 'complete') return; await sleep(100); } },
    eval: async (expr, timeoutMs = 600000) => {
      const r = await Promise.race([cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, s), sleep(timeoutMs).then(() => ({ timeout: true }))]);
      if (r.timeout) throw new Error('page evaluate timed out');
      if (r.exceptionDetails) throw new Error('page: ' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text));
      return r.result.value;
    }
  };
  return { page, close: () => { try { ws.close(); } catch (e) { /* closed */ } kill(); } };
}
