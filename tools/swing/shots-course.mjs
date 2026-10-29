// v3o course shots: OUT=dir P=prefix C=saltmarsh|heron|scout HI="0,3,5" QS=extra node --experimental-websocket golf-v3/shots-course.mjs
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v3o/', P = process.env.P || 'c', CO = process.env.C || 'saltmarsh', HI = (process.env.HI || '0,3,6,8').split(',').map(Number); fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const info = async n => { const r = await page.eval(`(()=>{const i=window.__g3R&&window.__g3R.info.render;return i?{calls:i.calls,tris:i.triangles}:null})()`); console.log(P, n, JSON.stringify(r)); };
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + (process.env.QS || '') + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1500);
  await page.eval(`V3.R.holes = GolfHoles.SPECS.filter(s => (s.course||'scout') === '${CO}').map(s => s.id)`);
  for (const hi of HI) { await page.eval(`V3.api.startHole(${hi})`); await sleep(600); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(2600);
    await page.shot(OUT + P + `-h${hi + 1}.png`); await info(`h${hi + 1} tee`); }
  if (process.env.FLAG) { await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26&devcam=flag' + (process.env.QS || '')); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1000);
    await page.eval(`V3.R.holes = GolfHoles.SPECS.filter(s => (s.course||'scout') === '${CO}').map(s => s.id)`); await page.eval(`V3.api.startHole(${HI[1]})`); await sleep(3500); await page.shot(OUT + P + `-flag-h${HI[1] + 1}.png`); }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
