// Scout Swing per-hole render cost (swing-qa-drops, 2026-12-02): node --experimental-websocket tools/swing/hole-perf.mjs [--holes id,id] [--json out.json]
// For each hole, in a headless Chrome at the phone tier (390 x 844, touch, ?q=phone) and the desktop tier (1280 x 800, ?q=desktop): a practice
// round on that hole, Skip to the address, the camera settled, then 90 frames sampled. Per frame: WebGL draw calls (drawElements/drawArrays and
// their instanced forms, counted by a wrapper installed before the page loads; the shadow pass included) and triangles (index or vertex count / 3
// times instances, triangle modes only). Plus the JS heap in use after a GC-free settle (Runtime.getHeapUsage) and three.js scene object counts.
// Swiftshader numbers: draw calls and triangles are exact, frame times are not a phone's. Budget: tools/perf-budgets.json swing callsMax 80.
import { serve, launch } from '../mechanics/cdp.mjs';
import fs from 'node:fs';
const argv = process.argv.slice(2), arg = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const ids = (arg('--holes') || 'lw1v2,au3,au4,lk5,auf2').split(','), sleep = ms => new Promise(r => setTimeout(r, ms));
const HOOK = `(() => { const P = window.__hp = { draws: 0, tris: 0, frames: [] };
  for (const K of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (K) {
    const tri = (gl, mode, n, inst) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0) * (inst || 1);
    const w = (name, f) => { const o = K.prototype[name]; if (o) K.prototype[name] = function () { P.draws++; P.tris += f(this, arguments); return o.apply(this, arguments); }; };
    w('drawElements', (g, a) => tri(g, a[0], a[1])); w('drawArrays', (g, a) => tri(g, a[0], a[2]));
    w('drawElementsInstanced', (g, a) => tri(g, a[0], a[1], a[4])); w('drawArraysInstanced', (g, a) => tri(g, a[0], a[2], a[3])); }
  const raf = window.requestAnimationFrame.bind(window), tick = t => { if (P.on) P.frames.push([P.draws, Math.round(P.tris), t]); P.draws = 0; P.tris = 0; raf(tick); }; raf(tick); })();`;
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), out = [];
for (const [W, H, dev] of [[390, 844, 'phone'], [1280, 800, 'desktop']]) { const { page, close } = await launch();
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: W < 700 ? 3 : 1, mobile: W < 700 });
    if (W < 700) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
    const url = srv.url + `/golf-v3/?fast&noloader&q=${dev}&day=2026-11-01`;
    await page.goto(url); await page.eval(`localStorage.setItem('ss.tut','1');localStorage.setItem('g3.guided','1')`); await page.goto(url + '&x');
    for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1" && V3.scout && V3.scout.root)', 10000).catch(() => false)); i++) await sleep(500);
    for (const id of ids) {
      await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(1500);
      await page.eval(`document.getElementById('skip') && document.getElementById('skip').click()`); await sleep(1200);
      for (let k = 0; k < 80 && !(await page.eval(`V3.mode === 'aim' && !V3.busy`)); k++) await sleep(250);
      for (let k = 0, last = '', same = 0; k < 66 && same < 5; k++) { const p = await page.eval('V3.cam.position.toArray().map(v => v.toFixed(3)).join()'); same = p === last ? same + 1 : 0; last = p; await sleep(300); }
      await sleep(1500); await page.send('HeapProfiler.collectGarbage').catch(() => {});
      await page.eval('__hp.frames = []; __hp.on = true');
      for (let k = 0; k < 600 && (await page.eval('__hp.frames.length')) < 90; k++) await sleep(100);
      const fr = await page.eval('__hp.on = false, __hp.frames'), heap = await page.send('Runtime.getHeapUsage');
      const sc = await page.eval(`(() => { let o = 0, m = 0, inst = 0; V3.api.world().scene.traverse(x => { o++; if (x.isMesh) m++; if (x.isInstancedMesh) inst++; }); return { objects: o, meshes: m, instanced: inst }; })()`);
      const c = fr.map(f => f[0]).sort((a, b) => a - b), t = fr.map(f => f[1]).sort((a, b) => a - b), dt = fr.slice(1).map((f, i) => f[2] - fr[i][2]).sort((a, b) => a - b);
      const med = L => L.length ? L[L.length >> 1] : null;
      const row = { dev, id, frames: fr.length, callsMed: med(c), callsMax: c[c.length - 1], trisMedK: Math.round(med(t) / 1000), trisMaxK: Math.round(t[t.length - 1] / 1000), heapMB: +(heap.usedSize / 1048576).toFixed(1), frameMsMed: +(med(dt) || 0).toFixed(1), ...sc };
      out.push(row); console.log(JSON.stringify(row)); }
    if (page.errors.length) console.log(dev, 'page errors', JSON.stringify(page.errors.slice(0, 3)));
  } catch (e) { console.log('FAIL', dev, e.message); } finally { await close(); } }
srv.close();
if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(out, null, 1));
