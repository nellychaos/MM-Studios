// Scout Kick screenshots and a headless smoke run: node --experimental-websocket kick/shots.mjs [outdir]
// It plays a free play moment with a real mouse: press on the ball (that stops play), then draw the evaluator's best option.
import { serve, launch } from '../tools/mechanics/cdp.mjs';
import fs from 'fs';
const out = process.argv[2] || '/tmp/kick-shots'; fs.mkdirSync(out, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)), { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
const SEED = +(process.env.SEED || 7);
const scr = (x, z) => page.eval(`(()=>{const c=__kick.cam;const v=new c.position.constructor(${x},0,${z}).project(c);return [ (v.x+1)/2*innerWidth, (1-v.y)/2*innerHeight ];})()`);
const mouse = (type, [x, y], ts) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, timestamp: ts });
async function touch(name, k, wait) { for (let i = 0; i < 200 && !(await page.eval("__kick.ST.phase==='live' && __kick.CAM.still && !(__kick.ST.freeze>0)")); i++) await sleep(80);
  await sleep(wait); if (k === 0) await page.shot(`${out}/${name}-live.png`);
  const b = await page.eval('__kick.ST.S.ball'), t0 = Date.now() / 1000; await mouse('mousePressed', await scr(b[0], b[1]), t0); await sleep(50);
  const L = await page.eval(`(()=>{const K=__kick,S=K.ST,E=K.G.options(S.M,S.T0+S.clock,S.ev,S.res.h),o=E.best,l=K.RU.lineFor(E.B,o);return {l,label:o.label,B:E.B}})()`);
  const n = L.l.pts.length - 1, gap = L.l.ms / n / 1000; for (let i = 1; i <= n; i++) { await mouse('mouseMoved', await scr(L.l.pts[i][0], L.l.pts[i][1]), t0 + i * gap); if (k === 0 && i === n - 3) { await sleep(60); await page.shot(`${out}/${name}-drawing.png`); } }
  await mouse('mouseReleased', await scr(L.l.pts[n][0], L.l.pts[n][1]), t0 + n * gap); await sleep(500); if (k === 0) await page.shot(`${out}/${name}-flight.png`);
  for (let i = 0; i < 120 && (await page.eval("__kick.ST.phase")) !== 'review'; i++) await sleep(100); await sleep(400); await page.shot(`${out}/${name}-review${k + 1}.png`);
  const d = await page.eval('(()=>{const d=__kick.ST.d;return {label:d.label,out:d.out,dec:d.dec,exe:d.exe,end:__kick.ST.res.end}})()'); console.log(name, k + 1, L.label, JSON.stringify(d)); return d; }
for (const [name, w, h] of (process.env.ONLY ? [['desk', 1280, 800]] : [['desk', 1280, 800], ['phone', 390, 844]])) {
  await page.size(w, h); await page.goto(srv.url + '/kick/?noloader'); for (let i = 0; i < 300 && !(await page.eval('!!window.__kickReady')); i++) await sleep(150); await sleep(1500);
  await page.shot(`${out}/${name}-title.png`);
  await page.eval(`(__kick.ST.mode='free',__kick.ST.played=0,__kick.startMoment(__kick.G.make(${SEED})))`); await sleep(300);
  for (let k = 0; k < 6; k++) { const d = await touch(name, k, k ? 300 : 900); if (d.end !== 'open') break; await page.eval("document.getElementById('rvGo').click()"); }
  await page.eval("document.getElementById('rvGo').click()"); await sleep(600); await page.shot(`${out}/${name}-end.png`);
  // replay check: the lines the browser stored give the same scores in node
  console.log(name, 'lines', JSON.stringify(await page.eval('__kick.ST.lines')));
}
console.log('errors', JSON.stringify(page.errors), await page.eval('document.body.dataset.err||""')); close(); srv.close();
