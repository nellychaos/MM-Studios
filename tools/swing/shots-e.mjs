// putting scale shots: node --experimental-websocket golf-v3/shots-e.mjs <prefix>
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v3e/'; fs.mkdirSync(OUT, { recursive: true }); const P = process.argv[2] || 'after';
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=daily&day=2026-10-26&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1500);
  for (const [n, d] of [['putt-3m', 3], ['putt-8m', 8]]) { await page.eval(`(()=>{const h=V3.api.H();V3.api.teleport(h.cup[0]-${d * .5},h.cup[1]-${d * .87})})()`); await sleep(2200); await page.shot(OUT + P + '-' + n + '.png');
    console.log(n, await page.eval(`JSON.stringify((()=>{const w=V3.api.world(),c=V3.api.cam,T=w.flag.parent?THREE:null;return {}})())`).catch(()=>'')); }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
