// dev-only (not deployed): swing-props frames (trees, water and ground objects), under the heavy lock. Per hole: the tee (aim mode), the
// approach (the ball about APP m short, aim mode), a low view across the water (when the hole has water), the tee furniture close up and the
// nearest tree group close up (trunks, roots and the contact shade). ROOT: the folder to serve (default this checkout; a `git archive` of an
// older commit for the before frames). OUT dir, HOLES ids, VIEWS (default tee,approach,water,close,trees), DPR, W x H (default 390 x 844),
// Q (extra query, e.g. &q=phone). The camera rows use V3.api.free (eye and look heights over the ground).
import { serve, launch } from '../mechanics/cdp.mjs'; import { heavyLock } from '../regress/lock.mjs'; import fs from 'fs'; import { execFileSync } from 'child_process';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname), OUT = (process.env.OUT || '/tmp/swing-props/').replace(/\/?$/, '/');
const IDS = (process.env.HOLES || 'lw1v2,lw6v2,lw2v2,sm2v2,sm6v2,sm7v2,hp1v2,hp9v2,my1v2,my5v2').split(','), DPR = +(process.env.DPR || 2), WW = +(process.env.W || 390), HH = +(process.env.H || 844);
const VIEWS = (process.env.VIEWS || 'tee,approach,water,close,trees').split(','), APP = +(process.env.APP || 70); fs.mkdirSync(OUT, { recursive: true });
const release = await heavyLock('swing-props shots');
const srv = await serve(ROOT.replace(/\/$/, '')), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
// a watchdog: a frame that makes no progress in 4 minutes (a hung page) ends the run, so the heavy lock is never held by a stuck capture
let dog = null; const pet = () => { clearTimeout(dog); dog = setTimeout(() => { console.log('ERR watchdog: no progress in 4 min, stopped'); try { close(); srv.close(); } catch (e) { /* gone */ } release(); process.exit(3); }, 240000); }; pet();
const jpg = async f => { pet(); await page.shot(f + '.png'); try { execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '84', f + '.png', '--out', f + '.jpg'], { stdio: 'ignore' }); fs.rmSync(f + '.png'); } catch (e) { /* keep the png */ } };
try { await page.send('Emulation.setDeviceMetricsOverride', { width: WW, height: HH, deviceScaleFactor: DPR, mobile: WW < 700 });
  const q = '/golf-v3/?noloader&day=2026-12-03' + (process.env.Q || '');
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
  const start = async id => { await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(3000);
    await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(3500); };
  const free = async (a, f) => { if (!a) return; await page.eval(`V3.api.free(${a.join(',')})`); await sleep(2600); await jpg(f); await page.eval('V3.api.address && V3.api.address()').catch(() => {}); await sleep(400); };
  for (const id of IDS) {
    pet(); await start(id);
    if (VIEWS.includes('tee')) await jpg(OUT + `${id}-tee`);
    if (VIEWS.includes('water')) await free(await page.eval(`(()=>{const H=V3.api.H(),W=H.wMesh;if(!W||!W.deep.length||!W.rim.length)return null;
      const t=H.tee;let best=null,bd=1e9;for(const p of W.rim){const d=Math.hypot(p[0]-t[0],p[1]-t[1]);if(d<bd&&H.inBounds(p[0],p[1])){bd=d;best=p;}}if(!best)best=W.rim[0];
      const dp=W.deep.reduce((a,q)=>q[3]>a[3]?q:a,W.deep[0]),dx=dp[0]-best[0],dy=dp[1]-best[1],l=Math.hypot(dx,dy)||1,ex=best[0]-dx/l*6,ey=best[1]-dy/l*6;
      return [ex,ey,1.7,best[0]+dx/l*60,best[1]+dy/l*60,-1]})()`), OUT + `${id}-water`);
    if (VIEWS.includes('close')) await free(await page.eval(`(()=>{const H=V3.api.H(),t=H.tee,d=Math.atan2(H.cup[0]-t[0],H.cup[1]-t[1]),c=Math.cos(d),s=Math.sin(d);
      const at=(fx,fy)=>[t[0]+c*fx+s*fy,t[1]-s*fx+c*fy];const e=at(4,-12),l=at(-7,0);return [e[0],e[1],2.1,l[0],l[1],.4]})()`), OUT + `${id}-close`);
    if (VIEWS.includes('trees')) await free(await page.eval(`(()=>{const H=V3.api.H(),t=H.tee;let best=null,bd=1e9;for(const q of H.trees){const d=Math.hypot(q[0]-t[0],q[1]-t[1]);if(d>18&&d<bd&&!/water|green|fairway/.test(H.surf(q[0],q[1]))){bd=d;best=q;}}
      if(!best)return null;const dx=best[0]-t[0],dy=best[1]-t[1],l=Math.hypot(dx,dy)||1,D=Math.max(22,best[3]*2.2);return [best[0]-dx/l*D,best[1]-dy/l*D,2.2,best[0],best[1],best[3]*.35]})()`), OUT + `${id}-trees`);
    if (VIEWS.includes('approach')) {
      await page.eval(`(()=>{const h=V3.api.H(),c=h.cup,P=h.spec.fair&&h.spec.fair[0]?h.spec.fair[0].pts:[];let best=null;for(let i=1;i<P.length;i++)for(let s=0;s<=1;s+=.02){const x=P[i-1][0]+(P[i][0]-P[i-1][0])*s,y=P[i-1][1]+(P[i][1]-P[i-1][1])*s,d=Math.hypot(c[0]-x,c[1]-y);if(d>=${APP}&&Math.hypot(x-h.tee[0],y-h.tee[1])>40&&h.surf(x,y)==='fairway')best=[x,y];}
        if(!best){const t=h.tee,d=Math.hypot(c[0]-t[0],c[1]-t[1]),k=Math.min(${APP},d*.6)/d;best=[c[0]-(c[0]-t[0])*k,c[1]-(c[1]-t[1])*k];}V3.api.teleport(best[0],best[1]);})()`);
      await sleep(4000); await jpg(OUT + `${id}-approach`); }
    console.log(id, 'done', JSON.stringify((page.errors || []).slice(-3)));
  }
  console.log('errors', JSON.stringify((page.errors || []).slice(0, 8)));
} catch (e) { console.log('ERR', e.message); } finally { clearTimeout(dog); await close(); srv.close(); release(); } process.exit(0);
