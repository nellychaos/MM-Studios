import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v3t/', QS = process.env.QS || '', PF = process.env.P || 'n'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const info = async n => { const r = await page.eval(`(()=>{const i=window.__g3R&&window.__g3R.info.render;return i?{calls:i.calls,tris:i.triangles}:null})()`); console.log(PF, n, JSON.stringify(r)); };
const M = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + QS + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1500);
  for (const [hi, dist, club, dy] of [[3, 7, 'P', 60], [6, 9, 'P', 90], [2, 35, 'LW', 120]]) {
    await page.eval(`V3.api.startHole(${hi})`); await sleep(600); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500);
    const ok = await page.eval(`(()=>{const h=V3.api.H(),c=h.cup;for(let k=0;k<36;k++){const a=k*10*Math.PI/180,x=c[0]+Math.sin(a)*${dist},y=c[1]+Math.cos(a)*${dist};const s=h.surf(x,y);if(${club === 'P'}?s==='green':s==='fairway'||s==='semi'){V3.st.ball=[x,y,h.h(x,y)];V3.api.address();return s}}return 'none'})()`);
    await sleep(2500); await page.eval(`V3.api.setClub('${club}',true)`); await sleep(1200);
    await page.shot(OUT + PF + `-h${hi + 1}-read.png`); await info(`h${hi + 1} ${ok} read`);
    const x = 195, y0 = 640; await M('mousePressed', x, y0); for (let i = 1; i <= 8; i++) { await M('mouseMoved', x, y0 + i * 3); await sleep(16); }
    for (let i = 1; i <= 14; i++) { await M('mouseMoved', x, y0 + 24 - i * (dy + 24) / 14); await sleep(16); } await sleep(150);
    await page.shot(OUT + PF + `-h${hi + 1}-drag.png`); await info(`h${hi + 1} drag`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: -1, y: -1 }).catch(() => {}); await page.eval(`(()=>{const e=new PointerEvent('pointercancel',{bubbles:true});document.getElementById('stage').dispatchEvent(e);return 1})()`); await sleep(300); }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
