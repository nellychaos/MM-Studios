import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v3-water/'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto='+(process.env.MODE||'daily')+'&day=2026-10-26&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(2000);
  for (let hi = 0; hi < 18; hi++) { const ok = await page.eval(`(()=>{try{V3.api.startHole(${hi});return 1}catch(e){return 0}})()`); if (!ok) break; await sleep(600); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(500);
    const r = await page.eval(`(()=>{const h=V3.api.H();const W=h.spec.layers.filter(l=>l.s==='water');if(!W.length)return null;const L=W[0];let c=L.pts?L.pts[Math.floor(L.pts.length/2)]:[L.x,L.y];const t=h.tee;let dx=t[0]-c[0],dy=t[1]-c[1],d=Math.hypot(dx,dy)||1;for(let k=6;k<80;k+=2){const x=c[0]+dx/d*k,y=c[1]+dy/d*k;const s=h.surf(x,y);if(s!=='water'){V3.api.teleport(x+dx/d*10,y+dy/d*10);return [h.id,s,Math.round(x),Math.round(y)]}}return null})()`);
    if (!r) continue; console.log(hi, JSON.stringify(r)); await sleep(2500); await page.shot(OUT + `h${hi}-${r[0]}-water.png`); }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
