// dev-only (not deployed): Scout Swing engine probe. Plays a list of holes in turn (practice, one hole each, then the list again), and on each
// hole, after the flyby and the camera settle: the draw calls per frame (counted at the WebGL calls), renderer.info triangles, the GPU
// resources three.js holds (geometries, textures, programs), the JS heap after a forced GC, the hole's build time (startRound to the hole in)
// and the mean / p95 frame time. A flat memory line across the repeats means no leak on hole switches.
//   flock /tmp/swing-test.lock node --experimental-websocket tools/swing/engine-perf.mjs [--holes lw1v2,au3,lk5,auf2] [--loops 2] [--json out.json]
import fs from 'node:fs';
import { serve, launch } from '../mechanics/cdp.mjs';
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const IDS = opt('holes', 'lw1v2,au3,lk5,auf2,lk2,au6').split(','), LOOPS = +opt('loops', 2), SECS = +opt('seconds', 3), Q = opt('q', 'laptop');
const ROOT = decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = await serve(ROOT), { page, close } = await launch(); const rows = [];
const DRAWS = `(() => { for (const K of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (K) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = K.prototype[n]; if (f) K.prototype[n] = function () { window.__dc = (window.__dc || 0) + 1; return f.apply(this, arguments); }; } })();`;
try {
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: DRAWS });
  const url = srv.url + `/golf-v3/?noloader&day=2026-11-01&q=${Q}`;
  await page.goto(url); await page.eval(`localStorage.setItem('ss.tut','1');localStorage.setItem('g3.guided','1')`); await page.goto(url + '&x');
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1" && V3.scout && V3.scout.root)', 10000).catch(() => false)); i++) await sleep(500);
  await page.send('HeapProfiler.enable');
  for (let L = 0; L < LOOPS; L++) for (const id of IDS) {
    const ms = await page.eval(`(() => { const t = performance.now(); V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide'); return performance.now() - t; })()`, 60000);
    await sleep(1500); await page.eval(`document.getElementById('skip') && document.getElementById('skip').click()`);
    for (let k = 0, last = ''; k < 30; k++) { const p = await page.eval('V3.cam.position.toArray().map(v => v.toFixed(2)).join()'); if (p === last) break; last = p; await sleep(300); }
    await sleep(800);
    const f = await page.eval(`new Promise(ok => { const t = [], dc = [], tri = []; let l = performance.now(), d0 = window.__dc || 0; const e = l + ${SECS * 1000};
      const s = n => { t.push(n - l); l = n; const d = window.__dc || 0; dc.push(d - d0); d0 = d; tri.push(window.__g3R.info.render.triangles); if (n < e) requestAnimationFrame(s); else { t.sort((a, b) => a - b); dc.sort((a, b) => a - b); tri.sort((a, b) => a - b);
        ok({ mean: t.reduce((a, b) => a + b, 0) / t.length, p95: t[Math.floor(t.length * .95)], draws: dc[dc.length >> 1], tris: tri[tri.length >> 1], calls: window.__g3R.info.render.calls }); } }; requestAnimationFrame(s); })`, SECS * 1000 + 30000);
    await page.send('HeapProfiler.collectGarbage'); await sleep(300); await page.send('HeapProfiler.collectGarbage');
    const heap = await page.send('Runtime.getHeapUsage');
    const m = await page.eval(`(() => { const i = window.__g3R.info, p = (window.__prof && window.__prof.holes) || [], h = p[p.length - 1] || {}; let objs = 0, meshes = 0, shadow = 0; V3.api.world().scene.traverse(o => { objs++; if (o.isMesh || o.isInstancedMesh || o.isPoints || o.isLine) { meshes++; if (o.castShadow) shadow++; } });
      return { geo: i.memory.geometries, tex: i.memory.textures, prog: (i.programs || []).length, build: (h.terrainTrees || 0) + (h.decor || 0), objs, meshes, shadow }; })()`);
    const row = { loop: L, id, startMs: Math.round(ms), build: m.build, draws: f.draws, tris: f.tris, geo: m.geo, tex: m.tex, prog: m.prog, heapMB: +(heap.usedSize / 1048576).toFixed(1), objs: m.objs, meshes: m.meshes, shadowCasters: m.shadow, frameMean: +f.mean.toFixed(1), frameP95: +f.p95.toFixed(1) };
    rows.push(row); console.log(JSON.stringify(row));
  }
  if (page.errors.length) console.log('page errors:', page.errors.slice(0, 5));
  if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(rows, null, 1));
} catch (e) { console.log('ERR', e.stack); } finally { close(); srv.close(); } process.exit(0);
