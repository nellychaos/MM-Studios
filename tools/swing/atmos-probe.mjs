// dev-only (not deployed): swing-atmosphere probe, under the heavy lock. Per hole: page errors, the atmosphere's counts, draw calls at the
// tee, the gust value and the sound placement. HOLES ids, Q (extra query, e.g. &q=phone). SHOT=dir saves a tee frame per hole.
import { serve, launch } from '../mechanics/cdp.mjs'; import { heavyLock } from '../regress/lock.mjs';
const IDS = (process.env.HOLES || 'sm1v2,sm3v2,sm6v2,sm8v2,sm9v2,hp2,hp6,longwater,lakeside,dunes,my4,my9').split(','), W = +(process.env.W || 390), Hh = +(process.env.H || 844);
const release = await heavyLock('swing-atmosphere probe');
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, '')), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: Hh, deviceScaleFactor: 1, mobile: W < 700 });
  const q = '/golf-v3/?noloader&day=2026-12-03' + (process.env.Q || '');
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
  for (const id of IDS) {
    await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(2500);
    await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(3000);
    const r = await page.eval(`(()=>{const w=V3.api.world(),A=w.atmos,R=window.__g3R;return JSON.stringify({tier:window.SwingQ.tier,counts:A&&A.counts,tufts:A&&A.tufts?A.tufts.IM.count:null,calls:R.info.render.calls,tris:R.info.render.triangles,progs:R.info.programs.length,sound:A&&{sea:A.sound.sea.length,falls:A.sound.falls},mark:w.decor&&w.decor.markKind})})()`);
    if (process.env.SHOT) await page.shot(process.env.SHOT + `/${id}.png`);
    if (process.env.BEAM && process.env.SHOT) { // the beam at its dusk strength (aC.w = 1), seen from 120 m off the lighthouse, darkened to read as dusk
      const ok = await page.eval(`(()=>{const w=V3.api.world(),A=w.atmos,d=w.decor;if(!A||!A.cards||!d||d.markKind!=='lighthouse')return false;const g=A.cards.geometry,P=g.attributes.aP,C=g.attributes.aC;for(let i=0;i<P.count;i++){const k=P.getX(i);if(k>4.5&&k<6.5)C.setW(i,1);}C.needsUpdate=true;
        const [x,y]=d.mark,H=V3.api.H(),c=H.cup,dx=x-c[0],dy=y-c[1],l=Math.hypot(dx,dy);V3.api.free(c[0]-dx/l*40,c[1]-dy/l*40,6,x,y,18);window.__g3R.toneMappingExposure*=.35;return true})()`);
      if (ok) { for (const k of [0, 1, 2, 3]) { await sleep(1700); await page.shot(process.env.SHOT + `/${id}-beam${k}.png`); } } }
    console.log(id, r, JSON.stringify((page.errors || []).slice(-3)));
  }
} catch (e) { console.log('ERR', e.message); } finally { await close(); srv.close(); release(); } process.exit(0);
