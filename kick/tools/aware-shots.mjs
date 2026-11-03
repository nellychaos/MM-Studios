// Awareness screenshots: scan beat, settled live view, look around, drawing, flight. node --experimental-websocket kick/tools/aware-shots.mjs [outdir]
import { serve, launch } from '../../tools/mechanics/cdp.mjs';
import fs from 'fs';
const out = process.argv[2] || '/tmp/kick-aware'; fs.mkdirSync(out, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
const scr = (x, z) => page.eval(`(()=>{const c=__kick.cam;const v=new c.position.constructor(${x},0,${z}).project(c);return [ (v.x+1)/2*innerWidth, (1-v.y)/2*innerHeight ];})()`);
const mouse = (type, [x, y], ts) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, timestamp: ts });
const info = () => page.eval('JSON.stringify({ph:__kick.ST.phase,scan:+__kick.ST.scan.toFixed(2),clock:+__kick.ST.clock.toFixed(2),edges:[...document.querySelectorAll(".edge")].filter(e=>e.style.display!=="none").length,hints:[...document.querySelectorAll(".hint")].filter(e=>e.style.display!=="none").map(e=>e.textContent),cam:__kick.cam.position.toArray().map(v=>+v.toFixed(1))})');
for (const [name, w, h] of [['desk', 1280, 800], ['phone', 390, 844]]) for (const seed of (process.env.SEEDS || '7,21').split(',').map(Number)) {
  await page.size(w, h); await page.goto(srv.url + '/kick/?noloader'); for (let i = 0; i < 300 && !(await page.eval('!!window.__kickReady && __kick.ready()')); i++) await sleep(150);
  await page.eval("localStorage.clear(),__kick.ST.pro=false"); const n = `${name}-${seed}`;
  await page.eval(`(__kick.ST.mode='free',__kick.ST.played=0,__kick.startMoment(__kick.G.make(${seed})))`); await sleep(400); await page.shot(`${out}/${n}-1-scan.png`); console.log(n, 'scan', await info());
  for (let i = 0; i < 200 && (await page.eval('__kick.ST.scan')) < 2.3; i++) await sleep(100); await sleep(1500); await page.shot(`${out}/${n}-2-live.png`); console.log(n, 'live', await info());
  await page.eval("dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))"); await sleep(3500); await page.shot(`${out}/${n}-3-look.png`); console.log(n, 'look', await info()); await page.eval("dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}))"); await sleep(900);
  if ((await page.eval('__kick.ST.phase')) !== 'live') { console.log(n, 'not live'); continue; }
  const b = await page.eval('__kick.ST.S.ball'), t0 = Date.now() / 1000; await mouse('mousePressed', await scr(b[0], b[1]), t0); await sleep(50);
  const L = await page.eval(`(()=>{const K=__kick,S=K.ST,E=K.G.options(S.M,S.T0+S.clock,S.ev,S.res.h);return {l:K.RU.lineFor(E.B,E.best),label:E.best.label}})()`);
  const k = L.l.pts.length - 1, gap = L.l.ms / k / 1000; for (let i = 1; i <= k; i++) { await mouse('mouseMoved', await scr(L.l.pts[i][0], L.l.pts[i][1]), t0 + i * gap); if (i === k - 3) await page.shot(`${out}/${n}-4-draw.png`); }
  await mouse('mouseReleased', await scr(L.l.pts[k][0], L.l.pts[k][1]), t0 + k * gap); await sleep(600); await page.shot(`${out}/${n}-5-flight.png`);
  for (let i = 0; i < 150 && (await page.eval("__kick.ST.phase")) !== 'review'; i++) await sleep(100); await sleep(1200); await page.shot(`${out}/${n}-6-review.png`); console.log(n, L.label, await page.eval('__kick.ST.d.out+" "+__kick.ST.d.dec')); }
const err = await page.eval('document.body.dataset.err||""'); if (err) console.log('ERR', err); await close(); process.exit(0);
