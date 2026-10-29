// v4 art: address framing survey on every hole: is Scout on screen at address? Also lists landmark moves. Not deployed.
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v4-art3/', SHOT = process.env.SHOT === '1'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1500);
  let ids = JSON.parse(await page.eval(`JSON.stringify(GolfHoles.SPECS.map(s => s.id))`)); if (process.env.IDS) ids = process.env.IDS.split(","); await page.eval(`V3.R.holes = ${JSON.stringify(ids)}`);
  for (let i = 0; i < ids.length; i++) { await page.eval(`V3.api.startHole(${i})`); await sleep(500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(+(process.env.WAIT||14000));
    const r = await page.eval(`(()=>{const w=V3.api.world(),c=V3.cam;let sc=null;w.scene.traverse(o=>{if(!sc&&o.isSkinnedMesh)sc=o});if(!sc)return 'noscout';sc.updateMatrixWorld(true);const V=new c.position.constructor();const pts=sc.skeleton.bones.map(bn=>bn.getWorldPosition(V.clone()).project(c));const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y),zs=pts.map(p=>p.z);const vis=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)].map(v=>+v.toFixed(2));return JSON.stringify({mode:V3.mode,box:vis,front:Math.max(...zs)<1,on:sc.visible})})()`);
    console.log(ids[i], r); if (SHOT) await page.shot(OUT + `addr-${ids[i]}.png`); }
  console.log('moves', await page.eval(`JSON.stringify(window.__markMoves||[])`)); console.log('err', await page.eval(`JSON.stringify(window.__errs||[])`));
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
