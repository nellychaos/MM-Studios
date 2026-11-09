// Scout Swing: before and after strips of Scout's swings and reactions, face-on, drawn in a headless Chrome on the game's own page.
//   node --experimental-websocket golf-v3/scout_strips.mjs <before scout.js> [out dir]
// The "before" rows load the given scout.js in place of golf-v3/scout.js (the page is the same, the file is swapped at the network);
// the "after" rows load the working copy. Out: <out dir>/scout-swings.jpg (D, 7 iron, putter; phase -1 the top to +1 the finish)
// and <out dir>/scout-reactions.jpg (the six reactions at 5, 12, 30, 50, 70, 88 and 97 percent of the time each one plays).
// Serve the repo root on 127.0.0.1:8831 first (as for scout_check.mjs). Scout is drawn alone, on a plain ground, with his club.
import { HEADLESS } from '../tools/chrome.cjs'; // --headless=new --mute-audio: no test plays sound
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [beforeFile, outDir = 'golf-v3/strips'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!beforeFile) { console.log('usage: node --experimental-websocket golf-v3/scout_strips.mjs <before scout.js> [out dir]'); process.exit(2); }
const url = 'http://127.0.0.1:8831/golf-v3/index.html?nowarm&noloader';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', sleep = ms => new Promise(r => setTimeout(r, ms));
const CW = 150, CH = 210, PH = [-1, -.6, -.3, 0, .3, .6, 1], FR = [.05, .12, .3, .5, .7, .88, .97];

const SHOOT = `(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 1200 && !(window.V3 && V3.scout && V3.scout.ready); i++) await w(25);
  const S = V3.scout; if (!S || !S.ready) return { err: 'Scout did not load' };
  const THREE = await import('three'), B = S.B;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(${CW}, ${CH}); r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0xe8e4dc); sc.add(new THREE.HemisphereLight(0xffffff, 0x8a7f70, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 5, 2); sc.add(sun);
  const home = S.root.parent; sc.add(S.root); S.root.visible = true;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshLambertMaterial({ color: 0xbfc8a8 })); ground.rotation.x = -Math.PI / 2; sc.add(ground);
  const cam = new THREE.PerspectiveCamera(40, ${CW} / ${CH}, .05, 50), ballW = new THREE.Vector3(0, 0, 0);
  const shot = () => { S.model.updateMatrixWorld(true); const h = B.hips.getWorldPosition(new THREE.Vector3()); ground.position.set(h.x, ballW.y + .001, h.z);
    cam.position.set(h.x + 3.4, h.y + .15, h.z); cam.lookAt(h.x, h.y + .12, h.z); r.render(sc, cam); return r.domElement.toDataURL('image/jpeg', .88); };
  const out = { swings: {}, reactions: {} };
  for (const id of ['D', '7i', 'P']) { S.place(ballW, 0, -1, id === 'P', id); out.swings[id] = ${JSON.stringify(PH)}.map(ph => { S.pose(ph); return shot(); }); S.pose(0); }
  S.place(ballW, 0, -1, false, '7i'); S.pose(0);
  for (const kind of ['celebrate', 'big', 'groan', 'brow', 'dejected', 'shrug']) { const d = S.emote(kind, 0); if (!d) { out.reactions[kind] = []; continue; } const at = ${JSON.stringify(FR)}.map(f => f * d), cells = []; let t = 0; S.tick(0, false);
    for (const a of at) { while (t + 1 / 60 <= a) { S.tick(1 / 60, false); t += 1 / 60; } cells.push(shot()); }
    while (S.emo) S.tick(1 / 60, false); out.reactions[kind] = cells; }
  home.add(S.root); r.dispose(); return out; })()`;

const COMPOSE = (title, rows, cols) => `(async () => {
  const rows = window.__ROWS, L = 120, T = 46, cv = document.createElement('canvas'); cv.width = L + ${cols.length} * ${CW}; cv.height = T + rows.length * ${CH};
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#222'; g.font = 'bold 13px sans-serif'; g.fillText(${JSON.stringify(title)}, 8, 18);
  g.font = '11px sans-serif'; ${JSON.stringify(cols)}.forEach((c, i) => g.fillText(c, L + i * ${CW} + 6, T - 6));
  const load = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  for (let i = 0; i < rows.length; i++) { const [label, cells] = rows[i], y = T + i * ${CH}; g.fillStyle = i % 4 < 2 ? '#222' : '#555'; g.font = 'bold 12px sans-serif';
    label.split('\\n').forEach((s, k) => g.fillText(s, 8, y + 20 + k * 16));
    for (let j = 0; j < cells.length; j++) { const im = await load(cells[j]); if (im) g.drawImage(im, L + j * ${CW}, y); }
    g.strokeStyle = '#999'; g.beginPath(); g.moveTo(0, y + .5); g.lineTo(cv.width, y + .5); g.stroke(); }
  return cv.toDataURL('image/jpeg', .85); })()`;

async function session(fn, swapBody) {
  const prof = mkdtempSync(join(tmpdir(), 'swing-strips-'));
  const chrome = spawn(CHROME, [...HEADLESS, '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
  try {
    let port = 0, wsUrl = null;
    for (let i = 0; i < 60 && !wsUrl; i++) { try { port = port || +readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; const t = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = t.find(x => x.type === 'page'); if (p) wsUrl = p.webSocketDebuggerUrl; } catch (e) { } await sleep(250); }
    if (!wsUrl) throw new Error('chrome did not start');
    const ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0; const wait = new Map();
    const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const x = wait.get(m.id); wait.delete(m.id); m.error ? x.rej(new Error(m.error.message)) : x.res(m.result); }
      if (m.method === 'Fetch.requestPaused') send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: Buffer.from(swapBody).toString('base64') }); });
    await send('Runtime.enable'); await send('Page.enable');
    if (swapBody) await send('Fetch.enable', { patterns: [{ urlPattern: '*/golf-v3/scout.js*', requestStage: 'Request' }] });
    await send('Page.navigate', { url }); await sleep(5000);
    return await fn(async (js, rv = true) => { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: rv, timeout: 600000 }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; });
  } finally { chrome.kill(); }
}

const before = await session(ev => ev(SHOOT), readFileSync(beforeFile, 'utf8'));
if (before.err) throw new Error('before: ' + before.err);
mkdirSync(outDir, { recursive: true });
await session(async ev => {
  const after = await ev(SHOOT); if (after.err) throw new Error('after: ' + after.err);
  const pair = (sec, k, name) => [[name + '\nbefore', before[sec][k]], [name + '\nafter', after[sec][k]]];
  const NAMES = { D: 'Driver', '7i': '7 iron', P: 'Putter', celebrate: 'celebrate', big: 'big (eagle)', groan: 'groan', brow: 'brow wipe', dejected: 'dejected', shrug: 'shrug' };
  const sheets = [['scout-swings.jpg', 'Scout Swing: swings, face-on (phase -1 the top, 0 address, +1 the finish)', ['D', '7i', 'P'].flatMap(k => pair('swings', k, NAMES[k])), PH.map(p => 'phase ' + p)],
    ['scout-reactions.jpg', 'Scout Swing: reactions after a shot (club hidden after, as scout.js does)', ['celebrate', 'big', 'groan', 'brow', 'dejected', 'shrug'].flatMap(k => pair('reactions', k, NAMES[k])), FR.map(f => Math.round(f * 100) + '% of the clip')]];
  for (const [file, title, rows, cols] of sheets) { await ev('window.__ROWS = ' + JSON.stringify(rows) + '; 0');
    const data = await ev(COMPOSE(title, rows, cols)); writeFileSync(join(outDir, file), Buffer.from(data.split(',')[1], 'base64')); console.log('wrote ' + join(outDir, file)); }
});
