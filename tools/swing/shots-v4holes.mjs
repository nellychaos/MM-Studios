// v4 holes: overhead, flyover and tee / overview camera shots for the distant-world check. OUT P HOLES(ids) QS. Not deployed.
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v4-holes/', P = process.env.P || 'fly', IDS = (process.env.HOLES || 'sm1,hp1,longwater').split(','), QS = process.env.QS || ''; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + QS + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1000);
  await page.eval(`V3.R.holes = ${JSON.stringify(IDS)}`);
  for (let i = 0; i < IDS.length; i++) { await page.eval(`window.__devcam=null;V3.api.startHole(${i})`); await sleep(300);
    // freeze the overview at fixed points of the flyover so the camera can settle (headless runs ~4 fps)
    { await page.eval(`(()=>{const h=V3.api.H(),t=h.tee,u=h.cup,m=[(t[0]+u[0])/2,(t[1]+u[1])/2],L=Math.hypot(u[0]-t[0],u[1]-t[1]);window.__devcam=[m[0]+.01,h.h(m[0],m[1])+L*1.25,-m[1]+L*.18,m[0],h.h(m[0],m[1]),-m[1]]})()`); for (let j = 0; j < 10; j++) { await page.eval(`V3.t=-1*5.5/(window.FAST||1)`); await sleep(350); } await page.shot(OUT + `${P}-${IDS[i]}-overhead.png`); }
    for (const [k, tag] of [[-1, 'long'], [-2, 'side']]) { if (k < 0) { await page.eval(`(()=>{const h=V3.api.H(),c=V3.cam,t=h.tee,u=h.cup,dx=u[0]-t[0],dy=u[1]-t[1],L=Math.hypot(dx,dy);const e=${k}===-1?[t[0]-dx/L*70,t[1]-dy/L*70,h.h(t[0],t[1])+45]:[t[0]+dy/L*160+dx*.3,t[1]-dx/L*160+dy*.3,h.h(t[0],t[1])+60];const m=[t[0]+dx*.6,t[1]+dy*.6];window.__devcam=[e[0],e[2],-e[1],m[0],h.h(m[0],m[1])+(${k}===-1?-10:0),-m[1]];})()`); await sleep(2500); await page.shot(OUT + `${P}-${IDS[i]}-${tag}.png`); console.log(P, IDS[i], tag, await page.eval(`JSON.stringify((()=>{const i=window.__g3R.info.render;return {calls:i.calls,tris:i.triangles}})())`)); continue; } await page.eval(`(()=>{V3.mode='overview';window.__flyK=${k};})()`);
      for (let j = 0; j < 14; j++) { await page.eval(`V3.t=${k}*5.5/(window.FAST||1)`); await sleep(350); }
      await page.shot(OUT + `${P}-${IDS[i]}-${tag}.png`); const r = await page.eval(`(()=>{const i=window.__g3R&&window.__g3R.info.render;return i?{calls:i.calls,tris:i.triangles}:null})()`); console.log(P, IDS[i], tag, JSON.stringify(r)); }
    await page.eval(`window.__devcam=null;V3.api.startHole(${i})`); await sleep(500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(5000); await page.shot(OUT + `${P}-${IDS[i]}-tee.png`); }
  console.log('err', await page.eval(`JSON.stringify(window.__errs||[])`));
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
