// v4 green-read verify (not deployed): put the ball on the green, address (putt), shoot + frame sequence. OUT HOLES QS URL P
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v4-green/', IDS = (process.env.HOLES || 'sm1,hp3,longwater').split(','), QS = process.env.QS || '', P = process.env.P || 'loc', SEQ = +(process.env.SEQ || 0); fs.mkdirSync(OUT, { recursive: true });
const srv = process.env.URL ? { url: process.env.URL } : await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + QS + '&cb=' + Date.now()); await sleep(2500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500);
  await page.eval(`V3.R.holes = ${JSON.stringify(IDS)}`);
  for (let i = 0; i < IDS.length; i++) { const id = IDS[i]; await page.eval(`V3.api.startHole(${i})`); await sleep(1500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500);
    for (const [tag, ang] of [['up', 0], ['down', Math.PI], ['cross', Math.PI / 2]]) {
      console.log(id, tag, await page.eval(`(()=>{const h=V3.api.H(),c=h.cup,g=h.grad(c[0],c[1]),m=Math.hypot(g[0],g[1])||1,ux=-g[0]/m,uy=-g[1]/m,ca=Math.cos(${ang}),sa=Math.sin(${ang}),dx=ux*ca-uy*sa,dy=ux*sa+uy*ca;let best=null;for(let r=6;r>2.5&&!best;r-=.5){const x=c[0]+dx*r,y=c[1]+dy*r;if(h.surf(x,y)==='green')best=[x,y];}if(!best)return 'nogreen';V3.st.ball=best;V3.st.lie='green';V3.api.address();return JSON.stringify({ball:best.map(v=>+v.toFixed(2)),mode:V3.mode,grade:(m*100).toFixed(1)+'%'})})()`));
      await sleep(+(process.env.WAIT || 14000)); await page.shot(OUT + `${P}-${id}-${tag}.png`); console.log('  chip', await page.eval(`(()=>{const e=document.getElementById('gread');const i=window.__g3R&&window.__g3R.info.render;return (e?e.style.display+' '+e.innerText.replace(/\\n/g,' / '):'none')+'  | calls '+(i&&i.calls)+' tris '+(i&&i.triangles)})()`));
      if (SEQ && tag === 'cross') for (let k = 0; k < 6; k++) { await sleep(400); await page.shot(OUT + `${P}-${id}-seq${k}.png`); } } }
  console.log('err', await page.eval(`JSON.stringify(window.__errs||[])`));
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
