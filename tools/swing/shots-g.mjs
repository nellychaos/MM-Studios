// v3g shots: node --experimental-websocket golf-v3/shots-g.mjs <prefix> [scout=0]
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v3g/'; fs.mkdirSync(OUT, { recursive: true }); const P = process.argv[2] || 'g', Q = process.argv[3] ? '&' + process.argv[3] : '';
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse' });
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=daily&day=2026-10-26' + Q + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(9000);
  await page.shot(OUT + P + '-address.png');
  // a slow driver-style pullback: hold at the top to show the tick and Scout's backswing
  const x = 300, y0 = 560; await mouse('mousePressed', x, y0); for (let i = 1; i <= 24; i++) { await mouse('mouseMoved', x, y0 + i * 5.5); await sleep(30); }
  await sleep(300); await page.shot(OUT + P + '-backswing.png');
  for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', x, y0 + 132 - i * 30); await sleep(12); } await mouse('mouseReleased', x, y0 - 170);
  await sleep(120); await page.shot(OUT + P + '-downswing.png'); await sleep(450); await page.shot(OUT + P + '-launch.png');
  await sleep(12000);
  // putt: teleport near the cup, show the putting stance, then a push
  await page.eval(`(()=>{const h=V3.api.H();V3.api.teleport(h.cup[0]-1.2,h.cup[1]-2.2)})()`); await sleep(9000); await page.shot(OUT + P + '-putt.png');
  const r = await page.eval(`JSON.stringify(V3.sweet||null)`); console.log('sweet', r);
  await mouse('mousePressed', x, y0); for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', x, y0 + i * 3); await sleep(25); } await sleep(200); await page.shot(OUT + P + '-putt-back.png');
  console.log(page.errors.join('\n'));
} catch (e) { console.log('ERR', e.message, page.errors.join('\n')); } finally { await close(); } process.exit(0);
