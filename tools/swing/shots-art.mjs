// art pass shots: node --experimental-websocket golf-v3/shots-art.mjs <prefix>
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v3-art/'; fs.mkdirSync(OUT, { recursive: true }); const P = process.argv[2] || 'after';
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const info = async n => { const r = await page.eval(`(()=>{const i=window.__g3R&&window.__g3R.info.render;return i?{calls:i.calls,tris:i.triangles}:null})()`); console.log(P, n, JSON.stringify(r)); };
const find = (surf, hi) => `(()=>{const h=V3.api.H();const b=h.tee,c=h.cup;let best=null;for(let k=0;k<4000;k++){const t=(k%97)/97,x=b[0]+(c[0]-b[0])*(.3+.6*t)+((k*37)%60-30),y=b[1]+(c[1]-b[1])*(.3+.6*t)+((k*53)%40-20);if(h.surf(x,y)==='${surf}'){best=[x,y];break}}if(best)V3.api.teleport(best[0],best[1]);return best})()`;
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=' + (process.env.MODE || 'daily') + '&day=2026-10-26&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(2000);
  await page.shot(OUT + P + '-tee.png'); await info('tee');
  const holes = (process.argv[3] || '0').split(',').map(Number);
  for (const hi of holes) { await page.eval(`V3.api.startHole(${hi})`); await sleep(600); await page.eval(`document.getElementById('skip').click()`); await sleep(600);
    for (const s of ['fairway', 'rough', 'bunker']) { const r = await page.eval(find(s)); if (!r) continue; await sleep(2200); await page.shot(OUT + P + `-h${hi}-${s}.png`); await info(s); }
    await page.eval(`(()=>{const h=V3.api.H();V3.api.teleport(h.cup[0]-3,h.cup[1]-5)})()`); await sleep(2500); await page.shot(OUT + P + `-h${hi}-green.png`); await info('green');
    await page.eval(`(()=>{const h=V3.api.H();V3.api.free(h.tee[0]-60,h.tee[1]-40,70,h.cup[0]*.6,h.cup[1]*.6,0)})()`); await sleep(1500); await page.shot(OUT + P + `-h${hi}-overview.png`); await info('overview'); }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
