// v4 art: hit one shot per hole and capture address (Scout idle), tracer in flight and the landing puff. OUT P C HI QS like shots-course.
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v4-art2/', P = process.env.P || 'f', CO = process.env.C || 'heron', HI = (process.env.HI || '1').split(',').map(Number), QS = process.env.QS || ''; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const info = async n => { const r = await page.eval(`(()=>{const i=window.__g3R&&window.__g3R.info.render;return i?{calls:i.calls,tris:i.triangles}:null})()`); console.log(P, n, JSON.stringify(r)); };
const M = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + QS + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1500);
  await page.eval(`V3.R.holes = GolfHoles.SPECS.filter(s => (s.course||'scout') === '${CO}').map(s => s.id)`);
  for (const hi of HI) { await page.eval(`V3.api.startHole(${hi})`); await sleep(600); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(14000);
    await page.shot(OUT + P + `-h${hi + 1}-address.png`); await info(`h${hi + 1} address`);
    const x = 195, y0 = 560; await M('mousePressed', x, y0); for (let i = 1; i <= 12; i++) { await M('mouseMoved', x, y0 + i * 14); await sleep(25); }
    for (let i = 1; i <= 6; i++) { await M('mouseMoved', x, y0 + 168 - i * 70); await sleep(12); } await M('mouseReleased', x, y0 - 252);
    for (const [ms, tag] of [[1600, 'flight'], [1400, 'flight2'], [900, 'land'], [2500, 'after']]) { await sleep(ms); await page.shot(OUT + P + `-h${hi + 1}-${tag}.png`); await info(`h${hi + 1} ${tag}`); } }
  console.log('err', await page.eval(`JSON.stringify(window.__errs||[])`));
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
