// Scout Sixes: no stray rabbit on the pitch (Nelson 2026-10-23: "a grey ghost rabbit in the middle of the pitch"). Opens the game in a
// throwaway headless Chrome and, many times a second through every scene, checks every visible mesh:
//   1. no old rabbit: under a fielder, the bowler, the non-striker or an umpire, only the shared rig draws (the old procedural rabbit's
//      meshes stay hidden; its skeleton is frozen at the ground's centre, so a shown old mesh is a ghost in the middle of the pitch)
//   2. nobody else on the pitch strip: between the popping creases and within 1.5 m of the middle stump line, before the ball is hit,
//      only the bowler, the two batters and the bowler's-end umpire may stand
//   3. every drawn shadow lies under a character, and no shadows stack on one spot
// Scenes: the title demo, free play on every ground with every kind of bowler (each field setting, keeper up and back, the keeper view
// after a ball that is left), the nets with the machine and the first match; desktop and phone.
//   node tools/pitch_ghost.mjs [url] [--phone|--desktop] [--quick]   (url default http://127.0.0.1:8793/sixes/prototype/index.html?debug)
// Exit 1 when a check fails. Needs Chrome (macOS path below).
import { HEADLESS } from '../../../tools/chrome.cjs'; // --headless=new --mute-audio: no test plays sound
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2), url = args.find(a => !a.startsWith('--')) || 'http://127.0.0.1:8793/sixes/prototype/index.html?debug';
const devices = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'], quick = args.includes('--quick');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', sleep = ms => new Promise(r => setTimeout(r, ms));

// the page side: tags every character's meshes, then scans one scene
const PAGE = `(${function () {
  const vis = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const fd = window.__fieldDir, cd = window.__castDir, bd = window.__bowlerDir, actors = [];
  for (const f of fd.team) actors.push({ who: 'fielder ' + f.name, f });
  if (cd) { if (cd.ns) actors.push({ who: 'non-striker', f: cd.ns, pitch: true }); if (cd.umpBowl) actors.push({ who: "bowler's-end umpire", f: cd.umpBowl, pitch: true }); if (cd.umpSq) actors.push({ who: 'square-leg umpire', f: cd.umpSq }); }
  if (bd) actors.push({ who: 'bowler', f: bd.f || bd, pitch: true });
  const owner = new Map(), rigOf = new Map();
  for (const a of actors) { a.f.group.traverse(o => { if (!owner.has(o)) owner.set(o, a); }); if (a.f.rig) a.f.rig.holder.traverse(o => rigOf.set(o, a)); }
  for (const R of window.__rigs || []) if (R.kind === 'scout') R.holder.traverse(o => { owner.set(o, { who: 'striker', pitch: true }); rigOf.set(o, owner.get(o)); });
  const v = new (window.__r3scene.position.constructor)();
  window.__ghostScan = () => { const S = window.__G.S, C = window.__getC(), bad = [], strip = C.stumpsY - (C.crease || 1.22);
    window.__r3scene.traverse(o => { if (!(o.isMesh || o.isSkinnedMesh) || !owner.has(o) || !vis(o)) return; const a = owner.get(o);
      if (a.f && a.f.rig && !rigOf.has(o)) { bad.push('old rabbit mesh shown: ' + a.who + ' (' + (o.name || o.type) + ')'); return; }
      if (a.pitch || (S && S.hit)) return;
      if (o.isSkinnedMesh && o.skeleton && o.skeleton.bones[0]) o.skeleton.bones[0].getWorldPosition(v); else o.getWorldPosition(v);
      if (Math.abs(v.x) < 1.5 && Math.abs(v.y) < strip && v.z < 3) bad.push('on the pitch: ' + a.who + ' (' + (o.name || o.type) + ') at ' + v.x.toFixed(1) + ', ' + (-v.y).toFixed(1)); });
    // 3. every drawn shadow lies under a character (the hips, within 0.9 m), and no two shadows stack on one spot (09a9f65: ten
    //    fielder shadows read the old frozen skeleton and stacked as a black circle at the ground's centre)
    let blobs = null; window.__r3scene.traverse(o => { if (o.isInstancedMesh && (o.name === 'playerShadows' || (!o.name && o.geometry.type === 'PlaneGeometry' && o.count === window.__blobs && o.material.transparent))) blobs = o; }); // builds before the name: the plane instanced mesh with __blobs instances
    if (blobs) { const hips = [], m4 = new (window.__r3scene.matrix.constructor)(), p = new (window.__r3scene.position.constructor)(), pts = [];
      for (const a of actors) { const b = a.f.rig && a.f.rig.bones.hips; /* hidden or culled actors too: a culled fielder keeps his shadow off screen */ if (b) b.getWorldPosition(p); else a.f.group.getWorldPosition(p); hips.push([p.x, p.y]); }
      for (const R of window.__rigs || []) if (R.kind === 'scout' && vis(R.holder)) { (R.bones.hips || R.root).getWorldPosition(p); hips.push([p.x, p.y]); }
      for (let i = 0; i < blobs.count; i++) { blobs.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); pts.push([p.x, p.y]);
        const d = Math.min(...hips.map(h => Math.hypot(h[0] - p.x, h[1] - p.y))); if (!(d < 0.9)) bad.push('shadow ' + i + ' under nobody: ' + p.x.toFixed(1) + ', ' + (-p.y).toFixed(1) + ' (nearest character ' + d.toFixed(1) + ' m)'); }
      const close = []; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < 0.05) close.push(i + '+' + j);
      if (close.length > 1) bad.push('shadows stacked on one spot: ' + close.slice(0, 4).join(', ')); }
    return [...new Set(bad)]; };
}})()`;

const SCENES = [['english', 'quick'], ['aussie', 'express'], ['english', 'trundler'], ['aussie', 'machine'], ['subcontinent', 'offspin'], ['subcontinent', 'legspin'], ['village', 'clubspin'], ['bridgetown', 'bouncer'], ['aussie', 'mystery']];
const RUN = (scenes, balls) => `(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), G = window.__G, out = [];
  for (let i = 0; i < 800 && !(window.__r3scene && G && G.S && window.__fieldDir && window.__castDir && window.__bowlerDir && window.__scoutMenu); i++) await w(25);
  const M = window.__scoutMenu; ${PAGE}; const watch = async (name, ms) => { const t0 = performance.now(); let n = 0; while (performance.now() - t0 < ms) { const b = window.__ghostScan(); n++; for (const x of b) out.push(name + ': ' + x); await w(120); } return n; };
  let scans = await watch('title demo', ${quick ? 3000 : 20000}); // the demo batter hits and runs
  for (const [venue, bw] of ${JSON.stringify(scenes)}) { M.startGame({ mode: 'free', venue, attack: [bw], tier: 'advanced', camera: 'behind' }); let done = 0, last = null; const t0 = performance.now();
    while (done < ${balls} && performance.now() - t0 < 40000) { const S = G.S; if (S !== last && S && S.phase === 'done') { last = S; done++; for (const x of window.__ghostScan()) out.push(venue + '/' + bw + ': ' + x); scans += await watch(venue + '/' + bw, 1800); if (window.__newBall) window.__newBall(); } else { for (const x of window.__ghostScan()) out.push(venue + '/' + bw + ': ' + x); scans++; await w(120); } } }
  M.startGame({ mode: 'nets', venue: 'nets', attack: ['machine'], tier: 'beginner', helper: 'Coach' }); scans += await watch('nets', ${quick ? 3000 : 8000});
  if (window.__firstMatch) { M.startGame({ mode: 'guided', venue: 'nets', attack: ['machine'], helper: 'Coach', tier: 'beginner' }); window.__firstMatch.start(true); scans += await watch('first match', ${quick ? 3000 : 6000}); window.__firstMatch.stop(); }
  return { scans, bad: [...new Set(out)] }; })()`;

async function run(device) {
  const prof = mkdtempSync(join(tmpdir(), 'sixes-ghost-')), sz = device === 'phone' ? [390, 844] : [1280, 720];
  const chrome = spawn(CHROME, [...HEADLESS, '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', `--window-size=${sz[0]},${sz[1]}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let port = 0, wsUrl = null; for (let i = 0; i < 60 && !wsUrl; i++) { try { port = port || +readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; const t = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = t.find(x => x.type === 'page'); if (p) wsUrl = p.webSocketDebuggerUrl; } catch {} if (!wsUrl) await sleep(200); }
    if (!wsUrl) throw new Error('chrome did not start');
    const ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0; const wait = new Map(), errs = [];
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); } if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 200)); });
    const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable');
    if (device === 'phone') { await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
    else await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await send('Page.enable'); await send('Page.navigate', { url }); await sleep(7000);
    const r = await send('Runtime.evaluate', { expression: RUN(quick ? SCENES.slice(0, 3) : SCENES, quick ? 1 : 2), awaitPromise: true, returnByValue: true, timeout: 600000 });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300));
    return { ...r.result.value, errs };
  } finally { chrome.kill(); }
}

let fails = 0;
for (const d of devices) { const r = await run(d);
  if (r.bad.length) { fails++; console.log(`FAIL ${d}: ${r.bad.length} problems in ${r.scans} scans`); for (const b of r.bad.slice(0, 20)) console.log('  ' + b); }
  else console.log(`PASS ${d}: no old rabbit shown, nobody else on the pitch strip, every shadow under a character (${r.scans} scans)`);
  if (r.errs.length) { fails++; console.log(`FAIL ${d}: page errors`, r.errs.slice(0, 3)); } }
console.log(fails ? 'PITCH GHOST CHECK FAILED' : 'PITCH GHOST CHECK PASS'); process.exitCode = fails ? 1 : 0;
