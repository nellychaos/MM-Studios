// Scout Swing: Scout's body check (paws and club against his torso), in a headless Chrome on the game's own page.
//   node --experimental-websocket golf-v3/scout_check.mjs [url]          the check; exit 1 on a failure
//   OUT=file.json ... also writes the full result
// url default http://127.0.0.1:8831/golf-v3/index.html?nowarm&noloader (serve the repo root on that port first).
// The torso test is the Sixes stance check's (sixes/prototype/tools/live_fixes_check.mjs, `stance`): the body's skinned vertices
// whose largest weight is hips, spine, chest or neck; for a point between the hips and the neck, the torso surface in its direction
// is the furthest torso vertex within a 0.05 m height slice (Scout's units) and a 20 degree cone; inside is 0.01 m short of it.
// Points: the heads of handR and handL, and with a club in the paw the grip socket (hand_R_prop) and the shaft from the grip to
// the head (every 10 percent past the grip).
// Swings: every club family (D, 3W, 5W, 4i hybrid, 7i, PW, SW) and the putter, the phase from -1.05 (the top) to +1 (the finish)
// in steps of 0.05, as scout.js poses it. Reactions: the six clips Swing plays (celebrate, celebrate_bat, groan, dejected,
// wipe_brow, walkback_shrug), every 1/60 s, with the blends, cuts and arms-out arc that scout.js gives each one (no club in a reaction). Also the head's largest
// second difference over the swing phase (a jerk proxy, cm per step squared).
import { HEADLESS } from '../tools/chrome.cjs'; // --headless=new --mute-audio: no test plays sound
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv.slice(2).find(a => !a.startsWith('--')) || 'http://127.0.0.1:8831/golf-v3/index.html?nowarm&noloader';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', sleep = ms => new Promise(r => setTimeout(r, ms));

const JS = `(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 1200 && !(window.V3 && V3.scout && V3.scout.ready && window.GolfSim); i++) await w(25);
  const S = V3.scout; if (!S || !S.ready) return { ok: false, notes: ['Scout did not load'] };
  const V = S.root.position.constructor, v = new V(), q = new V(), out = { ok: true, notes: [], clubs: {}, emotes: {}, strips: {} };
  const fail = m => { out.ok = false; out.notes.push(m); };
  let body = null; S.model.traverse(o => { if (!body && o.isSkinnedMesh && /^Scout_Body/.test(o.name)) body = o; });
  if (!body) return { ok: false, notes: ['no Scout_Body mesh'] };
  const names = body.skeleton.bones.map(b => b.name), si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight, idx = [];
  for (let i = 0; i < si.count; i++) { let bi = si.getX(i), bw = sw.getX(i); for (const [ci, wi] of [[si.getY(i), sw.getY(i)], [si.getZ(i), sw.getZ(i)], [si.getW(i), sw.getW(i)]]) if (wi > bw) { bw = wi; bi = ci; } if (/^(hips|spine|chest|neck)$/.test(names[bi])) idx.push(i); }
  const B = S.B, scl = new V(); S.model.getWorldScale(scl); const k = scl.x;   // Scout is drawn at 0.8: the slice and margin scale with him
  let pts = null;
  const torso = () => { pts = idx.map(i => { body.getVertexPosition(i, q); body.localToWorld(q); return q.clone(); }); };
  const depth = p => { const a = B.hips.getWorldPosition(new V()), c = B.neck.getWorldPosition(new V()), ax = c.clone().sub(a), L = ax.length(); ax.normalize();
    const t = p.clone().sub(a).dot(ax); if (t < 0 || t > L) return 0; const rad = p.clone().sub(a).addScaledVector(ax, -t), rr = rad.length(), dir = rad.clone().normalize(); let surf = 0;
    for (const x of pts) { const tv = x.clone().sub(a).dot(ax); if (Math.abs(tv - t) > 0.05 * k) continue; const rv = x.clone().sub(a).addScaledVector(ax, -tv), rl = rv.length(); if (rl > 1e-6 && rv.dot(dir) / rl > 0.94) surf = Math.max(surf, rv.dot(dir)); }
    const d = surf - 0.01 * k - rr; return surf > 0 && d > 0 ? d : 0; };
  const probe = clubOn => { S.model.updateMatrixWorld(true); torso(); const hits = [];
    const club = clubOn && S.club && S.club.visible;   // the grip socket matters only with a club in the paw
    for (const n of club ? ['handR', 'handL', 'hand_R_prop'] : ['handR', 'handL']) { const d = depth(B[n].getWorldPosition(new V())); if (d > 0) hits.push(n + ' ' + (d / k * 100).toFixed(1) + 'cm'); }
    if (club && S.clubHead) { const g = (B.hand_R_prop || B.handR).getWorldPosition(new V()), h = S.clubHead.getWorldPosition(new V());
      for (let t = 0.1; t < 1.0; t += 0.1) { const d = depth(g.clone().lerp(h, t)); if (d > 0) { hits.push('club@' + t.toFixed(1) + ' ' + (d / k * 100).toFixed(1) + 'cm'); break; } } }
    return hits; };
  const ballW = new V(0, 0, 0);
  for (const id of ['D', '3W', '5W', '4i', '7i', 'PW', 'SW', 'P']) {
    S.place(ballW, 0, -1, id === 'P', id); const bad = [], heads = [];
    for (let i = -21; i <= 20; i++) { const ph = i / 20; S.pose(ph); const h = probe(true); if (h.length) bad.push(ph.toFixed(2) + ': ' + h.join(', ')); heads.push(B.head.getWorldPosition(new V())); }
    let jerk = 0; for (let i = 1; i < heads.length - 1; i++) jerk = Math.max(jerk, heads[i + 1].clone().sub(heads[i]).sub(heads[i].clone().sub(heads[i - 1])).length() / k * 100);
    out.clubs[id] = { bad: bad.length, of: 42, jerk: +jerk.toFixed(2), first: bad.slice(0, 4) };
    if (bad.length) fail(id + ': ' + bad.length + ' of 42 phases (' + bad.slice(0, 2).join(' | ') + ')');
    S.pose(0); }
  // the reactions, played as scout.js plays them (an emote from address with the 7 iron)
  S.place(ballW, 0, -1, false, '7i');
  for (const kind of ['celebrate', 'big', 'groan', 'dejected', 'brow', 'shrug']) {
    const d = S.emote(kind, 0); if (!d) { fail('no clip for ' + kind); continue; } const bad = []; let f = 0;
    S.tick(0, false); for (let t = 0; t < d + 0.05; t += 1 / 60) { S.tick(1 / 60, false); f++; const h = probe(true); if (h.length) bad.push(f + ': ' + h.join(', ')); if (!S.emo) break; }
    out.emotes[kind] = { bad: bad.length, of: f, first: bad.slice(0, 3) }; if (bad.length) fail('emote ' + kind + ': ' + bad.length + ' of ' + f + ' frames (' + bad.slice(0, 2).join(' | ') + ')'); }
  S.pose(0);
  return out; })()`;

async function page(js) {
  const prof = mkdtempSync(join(tmpdir(), 'swing-scout-'));
  const chrome = spawn(CHROME, [...HEADLESS, '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
  try {
    let port = 0, wsUrl = null;
    for (let i = 0; i < 60 && !wsUrl; i++) { try { port = port || +readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; const t = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = t.find(x => x.type === 'page'); if (p) wsUrl = p.webSocketDebuggerUrl; } catch (e) { } await sleep(250); }
    if (!wsUrl) throw new Error('chrome did not start');
    const ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0; const wait = new Map(), errs = [];
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const x = wait.get(m.id); wait.delete(m.id); m.error ? x.rej(new Error(m.error.message)) : x.res(m.result); } if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 200)); });
    const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await send('Page.enable'); await send('Page.navigate', { url }); await sleep(5000);
    const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true, timeout: 600000 });
    if (r.exceptionDetails) return { ok: false, notes: ['page script: ' + JSON.stringify(r.exceptionDetails).slice(0, 400)], errs };
    return { ...r.result.value, errs };
  } finally { chrome.kill(); }
}

const res = await page(JS);
for (const [id, c] of Object.entries(res.clubs || {})) console.log(`${c.bad ? 'FAIL' : 'PASS'} swing ${id}: ${c.bad} of ${c.of} phases inside, head jerk ${c.jerk}${c.bad ? '  ' + c.first.join(' | ') : ''}`);
for (const [k, c] of Object.entries(res.emotes || {})) console.log(`${c.bad ? 'FAIL' : 'PASS'} reaction ${k}: ${c.bad} of ${c.of} frames inside${c.bad ? '  ' + c.first.join(' | ') : ''}`);
if (res.notes && !res.clubs) console.log(res.notes.join('\n'));
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(res, null, 1));
console.log(res.ok ? 'SCOUT CHECK PASS' : 'SCOUT CHECK FAILED'); process.exit(res.ok ? 0 : 1);
