// dev-only (not deployed): Mount Yodelmore frames. Per hole: the tee view (aim mode), an overview from behind and above, and a side view
// that shows the height change. OUT dir, HOLES ids (default my1..my9), DPR (default 2), W x H (default 390 x 844, a phone)
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/tmp/course4/', IDS = (process.env.HOLES || 'my1,my2,my3,my4,my5,my6,my7,my8,my9').split(','), DPR = +(process.env.DPR || 2), WW = +(process.env.W || 390), HH = +(process.env.H || 844);
const VIEWS = (process.env.VIEWS || 'tee,over,side').split(','); fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.send('Emulation.setDeviceMetricsOverride', { width: WW, height: HH, deviceScaleFactor: DPR, mobile: WW < 700 });
  const q = '/golf-v3/?noloader&fast&day=2026-11-01' + (process.env.Q || '');
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
  for (const id of IDS) {
    await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(3000);
    await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(3500);
    const info = await page.eval(`(()=>{const h=V3.api.H();return JSON.stringify({tee:h.h(...h.tee).toFixed(1),cup:h.h(...h.cup).toFixed(1),dist:document.getElementById('dPin').textContent,sub:document.querySelector('#dist small').textContent,club:document.getElementById('cName').textContent,calls:V3.api.world().renderer?null:null})})()`);
    if (VIEWS.includes('tee')) await page.shot(OUT + `${id}-tee.png`);
    const geo = JSON.parse(await page.eval(`(()=>{const h=V3.api.H(),t=h.tee,c=h.cup,dx=c[0]-t[0],dy=c[1]-t[1],L=Math.hypot(dx,dy);return JSON.stringify({t,c,ux:dx/L,uy:dy/L,L})})()`));
    const { t, c, ux, uy, L } = geo, mx = (t[0] + c[0]) / 2, my = (t[1] + c[1]) / 2;
    if (VIEWS.includes('over')) { await page.eval(`V3.api.free(${t[0] - ux * L * .35},${t[1] - uy * L * .35},${L * .55 + 30},${mx + ux * L * .08},${my + uy * L * .08},0)`); await sleep(2500); await page.shot(OUT + `${id}-over.png`); }
    if (VIEWS.includes('side')) { await page.eval(`V3.api.free(${mx + uy * L * .95},${my - ux * L * .95},${30},${mx},${my},0)`); await sleep(2500); await page.shot(OUT + `${id}-side.png`); }
    console.log(id, info); }
  console.log('errors', page.errors && page.errors.slice(0, 5));
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
