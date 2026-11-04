// Pull back aim screenshots: scan, live, aiming (preview), flight, review. node --experimental-websocket kick/tools/aim-shots.mjs [outdir]
import { serve, launch } from '../../tools/mechanics/cdp.mjs';
import fs from 'fs';
const out = process.argv[2] || '/tmp/kick-aim'; fs.mkdirSync(out, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
const scr = (x, z) => page.eval(`(()=>{const c=__kick.cam;const v=new c.position.constructor(${x},0,${z}).project(c);return [ (v.x+1)/2*innerWidth, (1-v.y)/2*innerHeight ];})()`);
const mouse = (type, [x, y]) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
const info = () => page.eval('JSON.stringify({ph:__kick.ST.phase,scan:+__kick.ST.scan.toFixed(2),clock:+__kick.ST.clock.toFixed(2),edges:[...document.querySelectorAll(".edge")].filter(e=>e.style.display!=="none").length})');
const plan = [['desk', 1280, 800, 7, 0, 0], ['desk', 1280, 800, 21, .6, 120], ['phone', 390, 844, 7, 0, 90], ['phone', 390, 844, 21, -.6, 0]];
for (const [name, w, h, seed, bow, off] of plan) {
  await page.size(w, h); await page.goto(srv.url + '/kick/?noloader'); for (let i = 0; i < 400 && !(await page.eval('!!window.__kickReady && __kick.ready() && !!__kick.POOL.all')); i++) await sleep(150);
  await page.eval("localStorage.clear(),__kick.ST.pro=false"); const n = `${name}-${seed}`;
  await page.eval(`(__kick.ST.mode='free',__kick.ST.played=0,__kick.startMoment(__kick.G.make(${seed})))`); await sleep(300); await page.shot(`${out}/${n}-1-ready.png`); console.log(n, "ready", await info()); await page.eval("document.getElementById(\"goPlay\").click()"); await sleep(250); await page.shot(`${out}/${n}-1b-ease.png`);
  for (let i = 0; i < 200 && (await page.eval('__kick.ST.scan')) < 1.9; i++) await sleep(100); await page.shot(`${out}/${n}-2-live.png`); console.log(n, 'live', await info());
  if ((await page.eval('__kick.ST.phase')) !== 'live') { console.log(n, 'not live'); continue; }
  { const b0 = await page.eval('__kick.ST.S.ball'); const q = await scr(b0[0], b0[1]); await mouse('mousePressed', [q[0], q[1] + off]); await sleep(80); }
  const P = JSON.parse(await page.eval(`(()=>{const K=__kick,S=K.ST,E=K.G.options(S.M,S.T0+S.clock,S.ev,S.res.h),o=E.best,t=o.kind==='shot'?[o.target[0],1]:o.target;return JSON.stringify({B:E.B,t,label:o.label,kind:o.kind})})()`));
  const d = Math.hypot(P.t[0] - P.B[0], P.t[1] - P.B[1]), ux = (P.t[0] - P.B[0]) / d, uz = (P.t[1] - P.B[1]) / d;
  const s0 = await scr(P.B[0], P.B[1]), s1 = await scr(P.B[0] - ux * 2, P.B[1] - uz * 2), vx = s1[0] - s0[0], vy = s1[1] - s0[1], vl = Math.hypot(vx, vy), full = .34 * Math.min(...await page.eval('[innerWidth,innerHeight]')), px = full * Math.pow(Math.max(0, (d - 2) / 46), 1 / 1.15);
  const start = [s0[0], s0[1] + off], endp = [start[0] + vx / vl * px, start[1] + vy / vl * px];
  await mouse('mouseMoved', start); await sleep(30);
  for (let i = 1; i <= 12; i++) { const u = i / 12, sw = Math.sin(Math.PI * u) * bow * px * .4; await mouse('mouseMoved', [start[0] + (endp[0] - start[0]) * u - vy / vl * sw, start[1] + (endp[1] - start[1]) * u + vx / vl * sw]); await sleep(30); }
  await sleep(200); await page.shot(`${out}/${n}-3-aim.png`); console.log(n, 'aim', P.label, Math.round(d), await info());
  await mouse('mouseReleased', endp); await sleep(700); await page.shot(`${out}/${n}-4-flight.png`);
  for (let i = 0; i < 150 && (await page.eval("__kick.ST.phase")) !== 'review'; i++) await sleep(100); await sleep(1200); await page.shot(`${out}/${n}-5-review.png`);
  console.log(n, 'result', await page.eval('(()=>{const d=__kick.ST.d,o=d.opts.find(q=>q.id===d.best);return JSON.stringify({out:d.out,dec:d.dec,exe:d.exe,aim:__kick.ST.lines.at(-1).aim,want:o&&[+(o.target[0]-d.from[0]).toFixed(1),+(o.target[1]-d.from[1]).toFixed(1)]})})()')); }
const err = await page.eval('document.body.dataset.err||""'); if (err) console.log('ERR', err); await close(); process.exit(0);
