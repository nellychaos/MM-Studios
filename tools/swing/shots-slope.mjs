// dev-only (not deployed): green read on 3 greens at 390x844. TAG=before|after, LOW=1 for ?lowfx, URL for live
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v5b-live/', TAG = process.env.TAG || 'after', IDS = (process.env.HOLES || 'sm1,hp3,lakeside').split(','); fs.mkdirSync(OUT, { recursive: true });
const srv = process.env.URL ? { url: process.env.URL } : await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const q = '/golf-v3/?auto=weekend&day=2026-10-26' + (process.env.LOW ? '&lowfx' : '');
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  await sleep(4000); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500); await page.eval(`V3.R.holes = ${JSON.stringify(IDS)}`);
  for (let i = 0; i < IDS.length; i++) { await page.eval(`V3.api.startHole(${i})`); await sleep(process.env.OV ? 5000 : 1500); if (process.env.OV) await page.shot(OUT + `${TAG}-${IDS[i]}-overview.png`); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500);
    await page.eval(`(()=>{const h=V3.api.H(),c=h.cup,g=h.grad(c[0],c[1]),m=Math.hypot(g[0],g[1])||1;for(const a of [.6,-.6,2,-2,3.1])for(let r=5;r>3;r-=.5){const ca=Math.cos(a),sa=Math.sin(a),dx=(-g[0]*ca+g[1]*sa)/m,dy=(-g[0]*sa-g[1]*ca)/m,x=c[0]+dx*r,y=c[1]+dy*r;if(h.surf(x,y)==='green'){V3.api.teleport(x,y);return}}})()`);
    await sleep(6000); await page.shot(OUT + `${TAG}${process.env.LOW ? '-low' : ''}-${IDS[i]}.png`); console.log(IDS[i], await page.eval(`(document.getElementById('gread')||{}).innerText`)); if (process.env.OV) { await page.eval(`V3.api.teleport(0,0)`); await sleep(5000); await page.shot(OUT + `${TAG}-${IDS[i]}-tee.png`); } }
  console.log('err', await page.eval(`JSON.stringify(window.__errs||[])`), page.errors);
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
