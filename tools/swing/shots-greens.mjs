// dev-only (not deployed): green edge frames with a free camera (no aim ring, no green read), under the heavy lock.
// Per hole: 'far' (35 m short of the cup on the approach line, 3 m up) and 'near' (14 m short, 1.6 m up), looking at the cup.
// OUT dir, HOLES ids, W x H (default 390 x 844, a phone), DPR (default 1)
import { serve, launch } from '../mechanics/cdp.mjs'; import { heavyLock } from '../regress/lock.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/tmp/greens/', IDS = (process.env.HOLES || 'lw1v2,lakeside').split(','), DPR = +(process.env.DPR || 1), WW = +(process.env.W || 390), HH = +(process.env.H || 844); fs.mkdirSync(OUT, { recursive: true });
const release = await heavyLock('greens shots');
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.send('Emulation.setDeviceMetricsOverride', { width: WW, height: HH, deviceScaleFactor: DPR, mobile: WW < 700 });
  const q = '/golf-v3/?noloader&fast&day=2026-12-03';
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
  for (const id of IDS) {
    await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(3000);
    await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(3000);
    // far, near: from the approach toward the cup; top: from above and behind; putt: from 3 m past the cup, 1.5 m up, toward the front edge
    const V = { far: [35, 3, 0], near: [14, 1.6, 0], top: [26, 18, 0], putt: [-3, 1.5, 1] }, VIEWS = (process.env.VIEWS || 'far,near,top,putt').split(',');
    for (const k of VIEWS) { const [d, z, back] = V[k];
      await page.eval(`(()=>{const h=V3.api.H(),c=h.cup,P=h.spec.fair[0].pts;let a=P[P.length-1];if(Math.hypot(a[0]-c[0],a[1]-c[1])<20)a=P.length>1?P[P.length-2]:h.tee;const dx=c[0]-a[0],dy=c[1]-a[1],L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L;
        if(${back}){let r=0;while(h.gE(c[0]-ux*r,c[1]-uy*r)<1&&r<40)r+=.25;V3.api.free(c[0]-ux*${d},c[1]-uy*${d},${z},c[0]-ux*(r+6),c[1]-uy*(r+6),0)}else V3.api.free(c[0]-ux*${d},c[1]-uy*${d},${z},c[0],c[1],.3)})()`);
      await sleep(2500); await page.shot(OUT + `${id}-${k}.png`); }
    console.log(id); }
  console.log('errors', page.errors && page.errors.slice(0, 5));
} catch (e) { console.log('ERR', e.message); } finally { await close(); release(); } process.exit(0);
