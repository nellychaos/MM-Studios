// Scout Kick screenshots and a headless smoke run: node --experimental-websocket kick/shots.mjs [outdir]
import { serve, launch } from '../tools/mechanics/cdp.mjs';
import fs from 'fs';
const out = process.argv[2] || '/tmp/kick-shots'; fs.mkdirSync(out, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)), { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
const SOL = JSON.parse((await import('node:fs')).readFileSync('/tmp/sol.json', 'utf8'));
// a real mouse drag with event timestamps on the drawing clock (the game times the line from the events, so CDP latency does not change it)
const drag = async (pts, mid, gap = 16) => { const t0 = Date.now() / 1000; for (const [i, [x, y]] of pts.entries()) { await page.send('Input.dispatchMouseEvent', { type: i ? 'mouseMoved' : 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, timestamp: t0 + i * gap / 1000 }); if (mid && i === +mid) await sleep(120); if (mid && i === +mid) await page.shot(mid.file || `${out}/drawing.png`); }
  const [x, y] = pts[pts.length - 1]; await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1, timestamp: t0 + (pts.length - 1) * gap / 1000 }); };
// screen position of a pitch point
const scr = (x, z) => page.eval(`(()=>{const c=__kick.cam;const v=new c.position.constructor(${x},0,${z}).project(c);return [ (v.x+1)/2*innerWidth, (1-v.y)/2*innerHeight ];})()`);
for (const [name, w, h] of (process.env.ONLY ? [['desk', 1280, 800]] : [['desk', 1280, 800], ['phone', 390, 844]])) {
  await page.size(w, h); await page.goto(srv.url + '/kick/?noloader'); for (let i = 0; i < 300 && !(await page.eval('!!window.__kickReady')); i++) await sleep(150); await sleep(1200);
  await page.shot(`${out}/${name}-title.png`);
  await page.eval("__kick.league()"); await sleep(300); await page.shot(`${out}/${name}-league.png`);
  await page.eval("__kick.startLevel(__kick.RU.LEVELS[1],'level')"); await sleep(1500); await page.shot(`${out}/${name}-level2.png`);
  // play the solver's lines with a real mouse, at the same drawing speed (the speed is part of the input)
  for (const [k, L] of SOL.entries()) { for (let i = 0; i < 200 && await page.eval('__kick.ST.busy || !__kick.CAM.still'); i++) await sleep(100); await sleep(300); const f = await page.eval('__kick.ST.from'), dx = f[0] - L.pts[0][0], dz = f[1] - L.pts[0][1], pts = [];
    for (const p of L.pts) pts.push(await scr(p[0] + dx, p[1] + dz));
    await drag(pts, k === SOL.length - 1 ? Object.assign(new Number(12), { file: `${out}/${name}-drawing.png` }) : null, L.ms / (L.pts.length - 1));
    await sleep(600); await page.shot(`${out}/${name}-${k ? 'shot' : 'pass'}.png`); await sleep(k === SOL.length - 1 ? 2400 : 2600); }
  await page.shot(`${out}/${name}-result.png`);
  console.log(name, JSON.stringify(await page.eval('(()=>{const r=__kick.RU.run(__kick.ST.lv,__kick.ST.lines,{wind:__kick.ST.lv.wind});return {raw:__kick.ST.lines,lines:__kick.ST.lines.map(l=>[l.pts.length,l.ms]),end:r.end,stars:r.stars}})()')));
}
console.log('errors', JSON.stringify(page.errors), await page.eval('document.body.dataset.err||""')); close(); srv.close();
