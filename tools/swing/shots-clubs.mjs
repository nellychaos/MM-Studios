// club close-ups: OUT=dir P=prefix node --experimental-websocket golf-v3/shots-clubs.mjs
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v3r/', P = process.env.P || 'before', QS = process.env.QS || ''; fs.mkdirSync(OUT, { recursive: true });
const CL = (process.env.CLUBS || 'D,3W,4i,7i,SW,P').split(','), PH = process.env.PH ? JSON.parse(process.env.PH) : [['addr', 0], ['top', -1], ['imp', 0]];
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const go = async dc => { await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + QS + (dc ? '&devcam=' + dc : '') + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(2500); };
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await go(''); const b = JSON.parse(await page.eval(`JSON.stringify((()=>{const s=V3.scout;return {b:s.ballW,yaw:V3.aim,ok:s.ready}})())`)); console.log(b);
  const a = b.yaw * Math.PI / 180, fx = Math.sin(a), fz = -Math.cos(a), nx = -fz, nz = fx, B = b.b; // f: target (world x,z), n: toward toe (away from Scout)
  const V = { face: [B.x + nx * 2.2 + fx * .2, B.y + .7, B.z + nz * 2.2 + fz * .2, B.x - nx * .3, B.y + .45, B.z - nz * .3],       // face-on, whole Scout
    dtl: [B.x - fx * 2.6 - nx * .5, B.y + 1, B.z - fz * 2.6 - nz * .5, B.x + fx * .3 - nx * .3, B.y + .35, B.z + fz * .3 - nz * .3], // down the line
    head: [B.x + fx * .32 + nx * .22, B.y + .1, B.z + fz * .32 + nz * .22, B.x - nx * .03, B.y + .02, B.z - nz * .03] };         // head close-up from in front/toe side
  for (const [vn, v] of Object.entries(V)) { if (process.env.VIEWS && !process.env.VIEWS.includes(vn)) continue; await go(v.map(x => x.toFixed(3)).join(','));
    for (const c of CL) { await page.eval(`V3.api.setClub('${c}',true);V3.scoutAddress()`); await sleep(400);
      for (const [pn, ph] of PH) { if (vn === 'head' && pn !== 'addr' && pn !== 'imp') continue; if (process.env.VIEWS && !process.env.VIEWS.includes(vn)) continue; await page.eval(`V3.scout.pose(${ph})`); await sleep(250); await page.shot(OUT + `${P}-${vn}-${c}-${pn}.png`); } } }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
