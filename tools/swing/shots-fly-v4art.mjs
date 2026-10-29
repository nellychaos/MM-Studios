// v4 art: flyover / overview camera shots for the distant-world check. OUT P HOLES(ids) QS. Not deployed.
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v4-art3/', P = process.env.P || 'fly', IDS = (process.env.HOLES || 'sm1,hp1,longwater').split(','), QS = process.env.QS || ''; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + QS + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1000);
  await page.eval(`V3.R.holes = ${JSON.stringify(IDS)}`);
  for (let i = 0; i < IDS.length; i++) { await page.eval(`window.__devcam=null;V3.api.startHole(${i})`); await sleep(300);
    // freeze the overview at fixed points of the flyover so the camera can settle (headless runs ~4 fps)
    for (const [k, tag] of [[.2, 'high'], [-1, 'long'], [-2, 'side']]) { if (k < 0) { await page.eval(`(()=>{const h=V3.api.H(),c=V3.cam,t=h.tee,u=h.cup,dx=u[0]-t[0],dy=u[1]-t[1],L=Math.hypot(dx,dy);const e=${k}===-1?[t[0]-dx/L*70,t[1]-dy/L*70,h.h(t[0],t[1])+45]:[t[0]+dy/L*160+dx*.3,t[1]-dx/L*160+dy*.3,h.h(t[0],t[1])+60];const m=[t[0]+dx*.6,t[1]+dy*.6];window.__devcam=[e[0],e[2],-e[1],m[0],h.h(m[0],m[1])+(${k}===-1?-10:0),-m[1]];})()`); await sleep(2500); await page.shot(OUT + `${P}-${IDS[i]}-${tag}.png`); console.log(P, IDS[i], tag, await page.eval(`JSON.stringify((()=>{const i=window.__g3R.info.render;return {calls:i.calls,tris:i.triangles}})())`)); continue; } await page.eval(`(()=>{V3.mode='overview';window.__flyK=${k};})()`);
      for (let j = 0; j < 14; j++) { await page.eval(`V3.t=${k}*5.5/(window.FAST||1)`); await sleep(350); }
      await page.shot(OUT + `${P}-${IDS[i]}-${tag}.png`); const r = await page.eval(`(()=>{const i=window.__g3R&&window.__g3R.info.render;return i?{calls:i.calls,tris:i.triangles}:null})()`); console.log(P, IDS[i], tag, JSON.stringify(r)); } }
  console.log('err', await page.eval(`JSON.stringify(window.__errs||[])`));
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
