// dev-only (not deployed): the frame cost of the swing-props switches, under the heavy lock. One page per state (quality.js ?qx= sets the
// switches by hand), the same hole and camera views, the mean and p95 frame time over SECS seconds per view, ROUNDS rounds in turn (so a busy
// machine hits every state alike). HOLES ids, Q (the tier, default laptop), W x H and DPR (default 1280 x 800 at 2: tools/perf.mjs desktop).
import { serve, launch } from '../mechanics/cdp.mjs'; import { heavyLock } from '../regress/lock.mjs';
const ROOT = decodeURIComponent(new URL('../..', import.meta.url).pathname), IDS = (process.env.HOLES || 'lw1v2,lw6v2').split(','), SECS = +(process.env.SECS || 5), ROUNDS = +(process.env.ROUNDS || 3);
const WW = +(process.env.W || 1280), HH = +(process.env.H || 800), DPR = +(process.env.DPR || 2), TIER = process.env.Q || 'laptop';
const STATES = (process.env.STATES || 'on;leafDetail:0;waterRefl:false,waterKinds:false,waterRings:false,wetBank:false;leafDetail:0,waterRefl:false,waterKinds:false,waterRings:false,wetBank:false,flowerHeads:false,rockDetail:1').split(';');
const release = await heavyLock('swing-props cost'); const srv = await serve(ROOT.replace(/\/$/, '')), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const res = {}; try { await page.send('Emulation.setDeviceMetricsOverride', { width: WW, height: HH, deviceScaleFactor: DPR, mobile: WW < 700 });
  for (let r = 0; r < ROUNDS; r++) for (const st of STATES) { const q = `/golf-v3/?noloader&day=2026-12-03&q=${TIER}` + (st === 'on' ? '' : '&qx=' + st);
    await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
    for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
    for (const id of IDS) { await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(3000);
      await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(4000);
      const f = await page.eval(`new Promise(ok => { const t = []; let l = performance.now(); const e = l + ${SECS * 1000}; const s = n => { t.push(n - l); l = n; if (n < e) requestAnimationFrame(s); else { t.sort((a, b) => a - b); ok([t.reduce((a, b) => a + b, 0) / t.length, t[Math.floor(t.length * .95)]]); } }; requestAnimationFrame(s); })`, SECS * 1000 + 20000);
      (res[st + ' @' + id] = res[st + ' @' + id] || []).push(f); } }
  for (const k in res) console.log(k.padEnd(120).slice(0, 120), res[k].map(f => f[0].toFixed(1) + '/' + f[1].toFixed(1)).join('  '));
} catch (e) { console.log('ERR', e.message); } finally { await close(); srv.close(); release(); } process.exit(0);
