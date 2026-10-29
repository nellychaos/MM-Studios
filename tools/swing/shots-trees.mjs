// tree shots: OUT=dir P=prefix node --experimental-websocket golf-v3/shots-trees.mjs
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v3j-trees/', P = process.env.P || 'after'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const info = async n => { const r = await page.eval(`(()=>{const i=window.__g3R&&window.__g3R.info.render;return i?{calls:i.calls,tris:i.triangles}:null})()`); console.log(P, n, JSON.stringify(r)); };
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + (process.env.QS || '') + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(2500);
  await page.shot(OUT + P + '-h0-tee.png'); await info('h0 tee');
  for (const hi of [1, 3, 4, 7]) { await page.eval(`V3.api.startHole(${hi})`); await sleep(600); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(2200);
    await page.shot(OUT + P + `-h${hi}-treeline.png`); await info(`h${hi} tee`);
    // close-up: stand ~9 m in front of the tree nearest the fairway centre line, 40% of the way to the cup
    const r = await page.eval(`(()=>{const h=V3.api.H(),b=h.tee,c=h.cup,px=b[0]+(c[0]-b[0])*.4,py=b[1]+(c[1]-b[1])*.4;let best=null,bd=1e9;for(const t of h.trees){const d=Math.hypot(t[0]-px,t[1]-py);if(d<bd){bd=d;best=t}}const dx=px-best[0],dy=py-best[1],d=Math.hypot(dx,dy)||1;for(let k=best[2]+7;k<60;k+=2){const x=best[0]+dx/d*k,y=best[1]+dy/d*k;if(h.surf(x,y)!=='water'){V3.api.teleport(x,y);return [x|0,y|0]}}return null})()`);
    if (r) { await sleep(2500); await page.shot(OUT + P + `-h${hi}-close.png`); await info(`h${hi} close`); } }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
