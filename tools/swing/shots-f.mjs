// daytime + green read shots: node --experimental-websocket golf-v3/shots-f.mjs <prefix>
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v3f/'; fs.mkdirSync(OUT, { recursive: true }); const P = process.argv[2] || 'after';
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=daily&day=2026-10-26&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1800);
  await page.shot(OUT + P + '-fairway.png');
  for (const [n, hi, dx, dy] of [['putt-A', 0, -2.5, -4.3], ['putt-B', 2, 3.5, -4]]) { await page.eval(`V3.api.startHole(${hi})`); await sleep(500); await page.eval(`document.getElementById('skip').click()`); await sleep(500);
    // pick the steepest spot near the cup for a clear slope read
    await page.eval(`(()=>{const h=V3.api.H();V3.api.teleport(h.cup[0]+(${dx}),h.cup[1]+(${dy}))})()`); await sleep(2500); await page.shot(OUT + P + '-' + n + '.png'); }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
