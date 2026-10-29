// Scout Golf v3c screenshots (skill controls): node --experimental-websocket golf-v3/shots-c.mjs -> /workspace/mm-studios-shots/golf-v3c/
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v3c/'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms)); const shot = n => page.shot(OUT + n + '.png');
const tp = (type, p) => page.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] });
try {
  await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=daily&day=2026-10-26'); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1800);
  await page.eval(`V3.api.target(170,420)`); await page.eval(`V3.api.pad(-6,0)`); await sleep(600); await shot('01-portrait-address-target-pad');
  const b0 = [290, 540]; await tp('touchStart', b0); for (let i = 1; i <= 8; i++) { await tp('touchMove', [b0[0], b0[1] + i * 15]); await sleep(30); }
  for (let i = 1; i <= 10; i++) { await tp('touchMove', [b0[0] + Math.sin(i / 10 * Math.PI) * 18 + i * 2, b0[1] + 120 - i * 30]); await sleep(12); }
  await shot('02-portrait-swing-mid'); await tp('touchEnd'); await sleep(500); await shot('03-portrait-swing-trace-flight'); await sleep(5000); await shot('04-portrait-landing-precision');
  await page.eval(`(()=>{const h=V3.api.H();V3.api.teleport(h.cup[0]-4,h.cup[1]-7)})()`); await sleep(1800); await shot('05-portrait-putt-slope-grain');
  await page.size(1280, 720); await page.goto(srv.url + '/golf-v3/?auto=daily&day=2026-10-26'); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1800); await shot('06-landscape-address');
  await page.eval(`document.getElementById('bHow').click()`); await page.eval(`document.body.classList.remove('play');document.getElementById('bHow').click()`); await sleep(400); await shot('07-how-to-play');
} catch (e) { console.log('ERR', e.message); } finally { await close(); }
console.log(fs.readdirSync(OUT).join(' ')); process.exit(0);
