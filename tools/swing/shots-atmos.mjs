// dev-only (not deployed): swing-atmosphere frames, under the heavy lock. Per hole: the tee (aim mode), the ball in flight (a real shot,
// the game's own flight camera, two frames), the green (the ball about APP m short, aim mode), and for a sea hole a low view along the shore.
// ROOT: the folder to serve (default this checkout; a `git archive` of an older commit for the before frames). OUT dir, HOLES ids,
// VIEWS (default tee,flight,green,shore), DPR (default 2), W x H (default 390 x 844, a phone), Q (extra query, e.g. &q=phone)
import { serve, launch } from '../mechanics/cdp.mjs'; import { heavyLock } from '../regress/lock.mjs'; import fs from 'fs'; import { execFileSync } from 'child_process';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname), OUT = (process.env.OUT || '/tmp/swing-atmos/').replace(/\/?$/, '/');
const IDS = (process.env.HOLES || 'sm1v2,sm6v2,hp2,hp6,longwater,lakeside,my1,my4').split(','), DPR = +(process.env.DPR || 2), WW = +(process.env.W || 390), HH = +(process.env.H || 844);
const VIEWS = (process.env.VIEWS || 'tee,flight,green,shore').split(','), APP = +(process.env.APP || 70); fs.mkdirSync(OUT, { recursive: true });
const release = await heavyLock('swing-atmosphere shots');
const srv = await serve(ROOT.replace(/\/$/, '')), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
// LEAVES=1: after each frame, how many leaves show and how far the farthest is from the edge of the nearest broadleaf or birch crown (m)
const leafStat = () => page.eval(`(()=>{const w=V3.api.world(),A=w.atmos,H=V3.api.H();if(!A||!A.cards||!A.counts||!A.counts.leaves)return 'no leaves';const IM=A.cards,m=IM.instanceMatrix.array,n0=IM.count-A.counts.leaves,T=H.trees.filter(t=>(t[4]||0)!==0);let n=0,far=0;
  for(let i=n0;i<IM.count;i++){const sx=Math.hypot(m[i*16],m[i*16+1],m[i*16+2]);if(m[i*16+13]<-1000||sx<1e-3)continue;n++;const x=m[i*16+12],y=-m[i*16+14];let d=1e9;for(const t of T)d=Math.min(d,Math.hypot(x-t[0],y-t[1])-t[2]);far=Math.max(far,d);}return n+' leaves, farthest '+far.toFixed(1)+' m past a crown edge'})()`);
const jpg0 = async f => { await page.shot(f + '.png'); try { execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', f + '.png', '--out', f + '.jpg'], { stdio: 'ignore' }); fs.rmSync(f + '.png'); } catch (e) { /* keep the png */ } };
const jpg = async f => { await jpg0(f); if (process.env.LEAVES) console.log('  ' + f.split('/').pop(), await leafStat()); };
try { await page.send('Emulation.setDeviceMetricsOverride', { width: WW, height: HH, deviceScaleFactor: DPR, mobile: WW < 700 });
  const q = '/golf-v3/?noloader&day=2026-12-03' + (process.env.Q || '');
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
  const start = async id => { await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(3000);
    await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(3500); };
  for (const id of IDS) {
    await start(id);
    if (VIEWS.includes('tee')) await jpg(OUT + `${id}-tee`);
    if (VIEWS.includes('shore')) { const sh = await page.eval(`(()=>{const w=V3.api.world(),c=w.cliff,H=V3.api.H();if(!c||!(w.atmos&&w.atmos.sea||c.beach))return null;const s=Math.sin(c.ang),k=Math.cos(c.ang),d=c.D0-30,x=c.cx+s*d,y=c.cy+k*d;return [x,y,s,k]})()`);
      if (sh) { const [x, y, s, k] = sh; await page.eval(`V3.api.free(${x - k * 8},${y + s * 8},9,${x + s * 120},${y + k * 120},-6)`); await sleep(3000); await jpg(OUT + `${id}-shore`); await page.eval('V3.api.address && V3.api.address()'); await sleep(800); } }
    if (VIEWS.includes('flight')) { page.eval(`V3.api.play(0, .92)`).catch(() => {}); const ht = () => page.eval(`(()=>{const b=V3.ball,h=V3.api.H();return b&&b.visible?b.position.y-h.h(b.position.x,-b.position.z):-1})()`);
      let top = 0, t0 = Date.now(); for (;;) { const y = await ht(); if (y > top) top = y; if ((y > 14 && y < top - .5) || Date.now() - t0 > 4000) break; await sleep(60); } await jpg(OUT + `${id}-flight`);
      for (t0 = Date.now(); Date.now() - t0 < 9000;) { const y = await ht(); if (y >= 0 && y < 2.5) break; await sleep(50); } await jpg(OUT + `${id}-flight2`); await sleep(6000); await start(id); }
    if (VIEWS.includes('green')) {
      await page.eval(`(()=>{const h=V3.api.H(),c=h.cup,P=h.spec.fair&&h.spec.fair[0]?h.spec.fair[0].pts:[];let best=null;for(let i=1;i<P.length;i++)for(let s=0;s<=1;s+=.02){const x=P[i-1][0]+(P[i][0]-P[i-1][0])*s,y=P[i-1][1]+(P[i][1]-P[i-1][1])*s,d=Math.hypot(c[0]-x,c[1]-y);if(d>=${APP}&&Math.hypot(x-h.tee[0],y-h.tee[1])>40&&h.surf(x,y)==='fairway')best=[x,y];}
        if(!best){const t=h.tee,d=Math.hypot(c[0]-t[0],c[1]-t[1]),k=Math.min(${APP},d*.6)/d;best=[c[0]-(c[0]-t[0])*k,c[1]-(c[1]-t[1])*k];}V3.api.teleport(best[0],best[1]);})()`);
      await sleep(4000); await jpg(OUT + `${id}-green`); }
    console.log(id, 'done', JSON.stringify((page.errors || []).slice(-3)));
  }
  console.log('errors', JSON.stringify((page.errors || []).slice(0, 8)));
} catch (e) { console.log('ERR', e.message); } finally { await close(); srv.close(); release(); } process.exit(0);
