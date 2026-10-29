// dev-only (not deployed): whole-green putt reads from the far side of each green, plus one zoomed map. URL for live, HOLES pinned ids, OUT dir
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v5d2/', IDS = (process.env.HOLES || 'sm4@F,hp9@B,lakeside@T,sm1@B,hp1@M').split(','), D = +(process.env.D || 14); fs.mkdirSync(OUT, { recursive: true });
const srv = process.env.URL ? { url: process.env.URL } : await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const q = '/golf-v3/?auto=weekend&day=2026-10-26';
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  await sleep(5000); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500); await page.eval(`V3.R.holes = ${JSON.stringify(IDS)}`);
  for (let i = 0; i < IDS.length; i++) { await page.eval(`V3.api.startHole(${i})`); await sleep(2500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500);
    // ball on the green, about 2 m in from the edge on the side away from the pin, so the whole green sits between ball and camera view
    const info = await page.eval(`(()=>{const h=V3.api.H(),c=h.cup,g=h.green;let best=null,bd=-1;for(let a=0;a<6.28;a+=.1)for(let r=0;r<60;r+=.5){const x=g.x+Math.sin(a)*r,y=g.y-Math.cos(a)*r;if(h.surf(x,y)!=='green')break;let ok=true;for(let q=0;q<8;q++)if(h.surf(x+2*Math.cos(q*.785),y+2*Math.sin(q*.785))!=='green')ok=false;if(!ok)continue;const d=Math.hypot(x-c[0],y-c[1]);if(d>bd&&d<${D || 22}){bd=d;best=[x,y]}}V3.api.teleport(best[0],best[1]);return JSON.stringify({id:V3.R.holes[V3.hi],pin:h.pin&&h.pin.name,cup:c,ball:best,d:bd.toFixed(1)})})()`);
    await sleep(6000); const f = OUT + `read-${IDS[i].replace('@', '-')}.png`; await page.shot(f);
    console.log(f, info, await page.eval(`JSON.stringify({chip:(document.getElementById('gread')||{}).innerText,r:(()=>{const c=document.getElementById('gread');if(!c)return null;const b=c.getBoundingClientRect();return [b.left,b.right]})(),sub:document.getElementById('hSub').textContent})`)); }
  await page.eval(`document.getElementById('bMap').click()`); await sleep(1500);
  for (let k = 0; k < 6; k++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 195, y: 400, deltaX: 0, deltaY: -400 }); await sleep(400); } await sleep(2500); await page.shot(OUT + `map-zoom-${IDS[IDS.length - 1].replace('@', '-')}.png`);
  console.log('err', await page.eval(`JSON.stringify(window.__errs||[])`), page.errors);
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
