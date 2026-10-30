// impact fx: node --experimental-websocket golf-v3/shots-fx.mjs
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v3r/', P = process.env.P || 'fx', TS = JSON.parse(process.env.TS || '[180,330,480]'); const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  for (const c of (process.env.CLUBS || 'D,7i,SW').split(',')) { const B = { x: 0, y: 1.69, z: 0 }, a = 3.454 * Math.PI / 180, fx = Math.sin(a), fz = -Math.cos(a), nx = -fz, nz = fx;
    const v = [B.x + nx * 1.6 + fx * .6, B.y + .5, B.z + nz * 1.6 + fz * .6, B.x + fx * .3, B.y + .15, B.z + fz * .3].map(x => x.toFixed(3)).join(',');
    await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26&devcam=' + v + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(2500);
    await page.eval(`V3.api.setClub('${c}',true);V3.scoutAddress();V3.scout.pose(-1);V3.scout.phase=-1`); await sleep(300); page.eval(`V3.api.play(0,.8,{club:'${c}'})`).catch(() => {});
    let last = 0; for (const t of TS) { await sleep(t - last); last = t; await page.shot(OUT + `${P}-${c}-${t}.png`); } }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
