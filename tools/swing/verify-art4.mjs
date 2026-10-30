// v4-art3 verify shots (not deployed): close-ups of bench, rakes, cart, landmark; flock scatter sequence. OUT HOLES(ids) QS
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v4-art4/', IDS = (process.env.HOLES || 'sm1,hp2').split(','), QS = process.env.QS || '', WHAT = (process.env.WHAT || 'bench,rake,cart,mark,birds').split(','); fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const dc = (tx, ty, dist, up, az) => page.eval(`(()=>{const h=V3.api.H(),tz=h.h(${tx},${ty}),ex=${tx}+Math.sin(${az})*${dist},ey=${ty}+Math.cos(${az})*${dist};window.__devcam=[ex,Math.max(tz,h.h(ex,ey))+${up},-ey,${tx},tz+.2,-(${ty})];})()`);
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26' + QS + '&cb=' + Date.now()); await sleep(1500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500);
  await page.eval(`V3.R.holes = ${JSON.stringify(IDS)}`);
  for (let i = 0; i < IDS.length; i++) { const id = IDS[i]; await page.eval(`window.__devcam=null;V3.api.startHole(${i})`); await sleep(1500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1000);
    console.log(id, await page.eval(`JSON.stringify(Object.keys(V3.api.world().decor||{}))`)); const D = JSON.parse(await page.eval(`JSON.stringify((()=>{const d=V3.api.world().decor||{};const c=d.cart;return {bench:d.bench,rakes:d.rakes,mark:d.mark,cart:c?[c.position.x,-c.position.z]:null}})())`));
    const shot = async (tag) => { await sleep(4000); await page.shot(OUT + `${id}-${tag}.png`); console.log(id, tag); };
    if (WHAT.includes('bench') && D.bench) { await dc(D.bench[0], D.bench[1], 3.2, 1.2, .9); await shot('bench'); await dc(D.bench[0], D.bench[1], 3.0, .25, 2.4); await shot('bench-low'); }
    if (WHAT.includes('rake') && D.rakes) for (const [k, r] of D.rakes.slice(0, 2).entries()) { await dc(r[0], r[1], 1.8, 1.1, .5 + k); await shot('rake' + k); await dc(r[0], r[1], 1.6, .3, 2 + k); await shot('rake' + k + '-low'); }
    if (WHAT.includes('cart') && D.cart) { await page.eval(`V3.api.world().decor.anim.length=0`); const c = JSON.parse(await page.eval(`JSON.stringify((()=>{const c=V3.api.world().decor.cart;return [c.position.x,-c.position.z]})())`)); await dc(c[0], c[1], 5, 1.6, .7); await shot('cart'); }
    if (WHAT.includes('mark') && D.mark) { await dc(D.mark[0], D.mark[1], 60, 18, .6); await shot('mark'); }
    if (WHAT.includes('birds')) { const f = JSON.parse(await page.eval(`JSON.stringify((()=>{const F=V3.api.world().flock;if(!F||!F.flocks)return null;const g=F.flocks.find(f=>f.mode==='ground')||F.flocks[0];const m=g.members[0];return {mode:g.mode,p:m.p}})())`));
      if (f) { await page.eval(`V3.api.world().flock.flocks.forEach(f=>{f.mode='land';f.t=0})`); await sleep(9000); const g = JSON.parse(await page.eval(`JSON.stringify(V3.api.world().flock.flocks.map(f=>[f.mode,f.members[0].p]))`)); const p = g[0][1]; console.log(id, 'flock', JSON.stringify(g.map(x => x[0])));
        await dc(p[0], p[1], 22, 6, 1.2); await shot('birds-0settled'); await page.eval(`window.__sc=[];V3.api.world().onBirdsScatter=(x,y,n,sp,w)=>window.__sc.push([n,sp,w]);V3.api.world().birdPoke(${p[0]},${p[1]},22,'land')`);
        for (const t of [1, 2, 3]) { await sleep(600); await page.shot(OUT + `${id}-birds-${t}scatter.png`); } console.log(id, 'scatter cb', await page.eval(`JSON.stringify(window.__sc)`)); } } }
  console.log('err', await page.eval(`JSON.stringify(window.__errs||[])`));
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
