// Scout Golf v3 screenshots: node --experimental-websocket golf-v3/shots.mjs -> /workspace/mm-studios-shots/golf-v3b/
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v3b/'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms)); const shot = n => page.shot(OUT + n + '.png');
const HOLES = ['lakeside', 'gap', 'dunes', 'dogleg', 'narrows', 'ridge', 'longwater', 'creek', 'home'];
try {
  await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`); await sleep(2500); await shot('00-menu-portrait');
  await page.size(1280, 720); await page.goto(srv.url + '/golf-v3/?fast&auto=weekend&day=' + (process.env.DAY || '2026-10-07') + ''); await sleep(1500);
  for (const [i, id] of HOLES.entries()) { const k = await page.eval(`V3.R.holes.indexOf('${id}')`); await page.eval(`V3.api.startHole(${k})`); await sleep(300);
    await page.eval(`document.getElementById('skip').click();document.getElementById('bMap').click()`); await sleep(1600); await shot(`${String(i + 1).padStart(2, '0')}-${id}-overview`);
    await page.eval(`document.getElementById('bMap').click()`); await sleep(1300); await shot(`${String(i + 1).padStart(2, '0')}-${id}-tee`); }
  // grass close-ups: find a spot of each surface and look at it from 6 m
  const S = ['tee', 'fairway', 'semi', 'rough', 'fescue', 'fringe', 'green', 'bunker', 'pot', 'waste', 'path', 'water'];
  for (const s of S) { const r = await page.eval(`(()=>{for(const id of ${JSON.stringify(HOLES)}){const h=GolfHoles.hole(id),[X0,X1,Y0,Y1]=h.bounds;for(let y=Y0+20;y<Y1;y+=3)for(let x=X0+15;x<X1-15;x+=3){if(h.surf(x,y)==='${s}'&&h.surf(x+3,y)==='${s}'&&h.surf(x,y+4)==='${s}')return [id,x,y]}}return null})()`);
    if (!r) continue; const k = await page.eval(`V3.R.holes.indexOf('${r[0]}')`); await page.eval(`V3.api.startHole(${k})`); await sleep(200);
    await page.eval(`V3.api.free(${r[1] - 2},${r[2] - 7},2.6,${r[1]},${r[2] + 4},0)`); await sleep(900); await shot(`grass-${s}`); }
  // play views
  await page.eval(`V3.api.startHole(V3.R.holes.indexOf('narrows'))`); await sleep(300); await page.eval(`document.getElementById('skip').click()`); await sleep(1200); await page.eval(`V3.api.preview(0,-260)`); await sleep(500); await shot('play-aim-preview');
  await page.eval(`V3.api.pad(0,6)`); await page.eval(`V3.api.play(0,.95)`); await sleep(700); await shot('play-flight'); await sleep(2500); await shot('play-after');
  await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?fast&auto=daily&day=' + (process.env.DAY || '2026-10-07') + ''); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1200); await shot('play-portrait-aim');
  const h = await page.eval(`(()=>{const h=V3.api.H();return [h.cup[0]-4,h.cup[1]-5]})()`); await page.eval(`V3.api.teleport(${h[0]},${h[1]})`); await sleep(1300); await shot('play-portrait-putt');
} catch (e) { console.log('ERR', e.message); } finally { await close(); }
console.log(fs.readdirSync(OUT).length + ' files');
process.exit(0);
