// Pro mode and Big Moments single frame screenshots: node --experimental-websocket kick/tools/pro-shots.mjs [outdir]
import { serve, launch } from '../../tools/mechanics/cdp.mjs';
import fs from 'fs';
const out = process.argv[2] || '/tmp/kick-pro'; fs.mkdirSync(out, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
const scr = (x, z) => page.eval(`(()=>{const c=__kick.cam;const v=new c.position.constructor(${x},0,${z}).project(c);return [ (v.x+1)/2*innerWidth, (1-v.y)/2*innerHeight ];})()`);
const mouse = (type, [x, y], ts) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, timestamp: ts });
const waitLive = async () => { for (let i = 0; i < 200 && !(await page.eval("__kick.ST.phase==='live' && __kick.CAM.still && !(__kick.ST.freeze>0)")); i++) await sleep(80); };
async function playFound(name) { await waitLive(); await sleep(500); await page.shot(`${out}/${name}-live.png`);
  const b = await page.eval('__kick.ST.S.ball'), t0 = Date.now() / 1000; await mouse('mousePressed', await scr(b[0], b[1]), t0); await sleep(50);
  const L = await page.eval(`(()=>{const K=__kick,S=K.ST,T=S.T0+S.clock,E=K.G.options(S.M,T,S.ev,S.res.h),St=K.G.stateAt(S.M,T,S.ev),o=K.RU.found(S.M,St,T,S.ev,S.res.h,E);return {l:K.RU.lineFor(E.B,o),label:o.label,found:!!o.found}})()`);
  const n = L.l.pts.length - 1, gap = L.l.ms / n / 1000; for (let i = 1; i <= n; i++) await mouse('mouseMoved', await scr(L.l.pts[i][0], L.l.pts[i][1]), t0 + i * gap);
  await mouse('mouseReleased', await scr(L.l.pts[n][0], L.l.pts[n][1]), t0 + n * gap); await sleep(500); await page.shot(`${out}/${name}-flight.png`);
  for (let i = 0; i < 150 && (await page.eval("__kick.ST.phase")) !== 'review'; i++) await sleep(100); for (let i = 0; i < 60 && !(await page.eval('__kick.CAM.still')); i++) await sleep(100); await sleep(300);
  await page.shot(`${out}/${name}-review.png`); const d = await page.eval('(()=>{const d=__kick.ST.d;return {label:d.label,out:d.out,dec:d.dec,beat:d.beat,note:document.getElementById("rvNote").textContent}})()'); console.log(name, L.label, L.found, JSON.stringify(d)); }
for (const [name, w, h] of [['desk', 1280, 800], ['phone', 390, 844]]) {
  await page.size(w, h); await page.goto(srv.url + '/kick/?noloader'); for (let i = 0; i < 300 && !(await page.eval('!!window.__kickReady && __kick.ready()')); i++) await sleep(150); await sleep(1200);
  await page.eval("localStorage.clear(),__kick.ST.pro=false,document.getElementById('pPro').click()"); await page.shot(`${out}/${name}-title.png`);
  await page.eval(`(__kick.ST.mode='free',__kick.ST.played=0,__kick.startMoment(__kick.G.make(${+(process.env.SEED || 7)})))`); await playFound(`${name}-pro`);
  await page.eval("__kick.bigMenu()"); await sleep(400); await page.shot(`${out}/${name}-big-list.png`);
  await page.eval(`__kick.bigPlay(${+(process.env.BIGI || 0)})`); await playFound(`${name}-big`); await page.eval("document.getElementById('rvGo').click()"); await sleep(500); await page.shot(`${out}/${name}-big-end.png`);
  console.log(name, 'end:', await page.eval("document.getElementById('endLine').textContent")); }
const err = await page.eval('document.body.dataset.err||""'); if (err) console.log('ERR', err); await close(); srv.close && srv.close(); process.exit(0);
