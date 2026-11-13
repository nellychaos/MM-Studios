// dev-only (not deployed): Saltmarsh v2 frames, under the heavy lock. Per hole: the tee view (aim mode), the green view (the ball on the
// approach, about APP metres short of the cup along the fairway, in aim mode) and an overview from behind and above.
// OUT dir, HOLES ids (default sm1v2..sm9v2), VIEWS (default tee,green,over), DPR (default 2), W x H (default 390 x 844, a phone)
import { serve, launch } from '../mechanics/cdp.mjs'; import { heavyLock } from '../regress/lock.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/tmp/saltmarsh-v2/', IDS = (process.env.HOLES || 'sm1v2,sm2v2,sm3v2,sm4v2,sm5v2,sm6v2,sm7v2,sm8v2,sm9v2').split(','), DPR = +(process.env.DPR || 2), WW = +(process.env.W || 390), HH = +(process.env.H || 844);
const VIEWS = (process.env.VIEWS || 'tee,green,over').split(','), APP = +(process.env.APP || 70); fs.mkdirSync(OUT, { recursive: true });
const release = await heavyLock('saltmarsh-v2 shots');
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.send('Emulation.setDeviceMetricsOverride', { width: WW, height: HH, deviceScaleFactor: DPR, mobile: WW < 700 });
  const q = '/golf-v3/?noloader&fast&day=2026-12-03' + (process.env.Q || '');
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
  for (const id of IDS) {
    await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(3000);
    await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(3500);
    const info = await page.eval(`(()=>{const h=V3.api.H();return JSON.stringify({tee:h.h(...h.tee).toFixed(1),cup:h.h(...h.cup).toFixed(1),dist:document.getElementById('dPin').textContent,sub:document.querySelector('#dist small').textContent,club:document.getElementById('cName').textContent})})()`);
    if (VIEWS.includes('tee')) await page.shot(OUT + `${id}-tee.png`);
    const geo = JSON.parse(await page.eval(`(()=>{const h=V3.api.H(),t=h.tee,c=h.cup,dx=c[0]-t[0],dy=c[1]-t[1],L=Math.hypot(dx,dy);return JSON.stringify({t,c,ux:dx/L,uy:dy/L,L})})()`));
    const { t, c, ux, uy, L } = geo, mx = (t[0] + c[0]) / 2, my = (t[1] + c[1]) / 2;
    if (VIEWS.includes('over')) { await page.eval(`V3.api.free(${t[0] - ux * L * .35},${t[1] - uy * L * .35},${L * .55 + 30},${mx + ux * L * .08},${my + uy * L * .08},0)`); await sleep(2500); await page.shot(OUT + `${id}-over.png`); }
    if (VIEWS.includes('green')) { // the approach: the last fairway point APP m or more short of the cup on the main line (not the tee apron), else straight back from the cup toward the tee
      const at = await page.eval(`(()=>{const h=V3.api.H(),c=h.cup,P=h.spec.fair[0].pts;let best=null;for(let i=1;i<P.length;i++)for(let s=0;s<=1;s+=.02){const x=P[i-1][0]+(P[i][0]-P[i-1][0])*s,y=P[i-1][1]+(P[i][1]-P[i-1][1])*s,d=Math.hypot(c[0]-x,c[1]-y);if(d>=${APP}&&Math.hypot(x-h.tee[0],y-h.tee[1])>40&&h.surf(x,y)==='fairway')best=[x,y];}
        if(!best){const t=h.tee,d=Math.hypot(c[0]-t[0],c[1]-t[1]),k=Math.min(${APP},d*.6)/d;best=[c[0]-(c[0]-t[0])*k,c[1]-(c[1]-t[1])*k];}V3.api.teleport(best[0],best[1]);return JSON.stringify(best.map(v=>Math.round(v)))})()`);
      await sleep(4000); await page.shot(OUT + `${id}-green.png`); console.log(id, 'green view from', at); }
    console.log(id, info); }
  console.log('errors', page.errors && page.errors.slice(0, 5));
} catch (e) { console.log('ERR', e.message); } finally { await close(); release(); } process.exit(0);
