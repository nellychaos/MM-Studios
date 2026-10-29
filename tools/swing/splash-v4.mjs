// v4 splash verify (not deployed): steer a real full shot into water (test-only wrapper on the page's GolfSim.shoot aim/power), capture a frame sequence. OUT HOLE QS P
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v4-splash/', ID = process.env.HOLE || 'lakeside', QS = process.env.QS || '', P = process.env.P || 'splash'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const M = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + QS + '&cb=' + Date.now()); await sleep(2500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500);
  await page.eval(`V3.R.holes = ['${ID}']`); await page.eval(`V3.api.startHole(0)`); await sleep(1500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(14000);
  console.log(await page.eval(`(()=>{const S=GolfSim,o=S.shoot,h=V3.api.H(),b=V3.st.ball,c=V3.club;let f=null;const a0=Math.atan2(h.cup[0]-b[0],h.cup[1]-b[1])*180/Math.PI;let best=null;for(let da=-40;da<=40;da+=2)for(let p=.3;p<=1;p+=.05){const a=a0+da,r=o(h,b,a,c,p,0,0,[0,0],{lie:'tee'});if(r.water){const sc=Math.abs(da)+(r.landings&&r.landings[0]&&r.landings[0][2]==='water'?0:50);if(!best||sc<best[0])best=[sc,a,p];}}if(best)f=[best[1],best[2]];window.__dbg=JSON.stringify({a0,best});
    if(!f)return 'none '+window.__dbg;S.shoot=function(H,ball,aim,club,p,sx,sy,w,opt){if(club!=='P'&&window.__force){return o.call(this,H,ball,f[0],club,f[1],0,0,[0,0],opt);}return o.apply(this,arguments)};window.__force=1;return JSON.stringify({club:c,f})})()`));
  const x = 195, y0 = 560; await M('mousePressed', x, y0); for (let i = 1; i <= 12; i++) { await M('mouseMoved', x, y0 + i * 14); await sleep(25); }
  for (let i = 1; i <= 6; i++) { await M('mouseMoved', x, y0 + 168 - i * 70); await sleep(12); } await M('mouseReleased', x, y0 - 252);
  const t0 = Date.now(); let k = 0; while (Date.now() - t0 < 16000) { await page.shot(OUT + `${P}-${String(k++).padStart(2, '0')}.png`); await sleep(250); }
  console.log('frames', k, 'err', await page.eval(`JSON.stringify(window.__errs||[])`));
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
