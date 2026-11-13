// dev-only (not deployed): what each swing-atmosphere effect costs per frame, under the heavy lock. The desktop perf profile (1280 x 800,
// pixel ratio 2); per hole, the mean frame time over 4 s at the tee with everything on, then with one effect off at a time.
// HOLES ids (default sm2,dogleg,longwater: the perf day's), W, H, DPR.
import { serve, launch } from '../mechanics/cdp.mjs'; import { heavyLock } from '../regress/lock.mjs';
const IDS = (process.env.HOLES || 'sm2,dogleg,longwater').split(','), W = +(process.env.W || 1280), Hh = +(process.env.H || 800), DPR = +(process.env.DPR || 2);
const release = await heavyLock('swing-atmosphere cost');
const srv = await serve((process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname)).replace(/\/$/, '')), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: Hh, deviceScaleFactor: DPR, mobile: false });
  const q = '/golf-v3/?noloader&day=2026-12-03' + (process.env.Q || '');
  await page.goto(srv.url + q); await page.eval(`localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + q + '&cb=' + Date.now());
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
  const ft = () => page.eval(`new Promise(r => { const t = []; let l = performance.now(); const f = n => { t.push(n - l); l = n; if (t.length < 240) requestAnimationFrame(f); else { t.sort((a, b) => a - b); r((t.reduce((a, b) => a + b, 0) / t.length).toFixed(1) + ' p95 ' + t[Math.floor(t.length * .95)].toFixed(1)); } }; requestAnimationFrame(f); })`);
  for (const id of IDS) {
    await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(2500);
    await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(3000);
    const out = { all: await ft() };
    const T = { cards: `A.cards&&(A.cards.visible=v)`, tufts: `A.tufts&&(A.tufts.IM.visible=v)`, gust: `w.U.uGust&&(w.U.uGust.value=v?1:0)`, water: `w.holeG.traverse(o=>{if(o.geometry&&o.geometry.attributes.aS)o.visible=v})`, sea: `w.holeG.traverse(o=>{if(o.geometry&&o.geometry.type==='RingGeometry'&&o.material&&o.material.vertexColors)o.visible=v})` };
    for (const k in T) { await page.eval(`(()=>{const w=V3.api.world(),A=w.atmos||{},v=false;${T[k]}})()`); out['-' + k] = await ft(); await page.eval(`(()=>{const w=V3.api.world(),A=w.atmos||{},v=true;${T[k]}})()`); }
    if (process.env.ALT) { const set = (on, step) => page.eval(`(()=>{const w=V3.api.world(),A=w.__A||(w.__A=w.atmos);if(!A)return;A.cards&&(A.cards.visible=${on});A.tufts&&(A.tufts.IM.visible=${on});w.U.uGust.value=${on}?1:0;const g=w.SU.uGrade.value;if(!w.__g)w.__g=Array.from(g);g.set(${on}?w.__g:[0,0,0,0]);w.atmos=${step}?A:null;})()`);
      for (let k = 0; k < 3; k++) { await set(false, false); out['off' + k] = await ft(); await set(false, true); out['stepOnly' + k] = await ft(); await set(true, true); out['on' + k] = await ft(); } }
    out.again = await ft(); console.log(id, JSON.stringify(out), JSON.stringify((page.errors || []).slice(-2)));
  }
} catch (e) { console.log('ERR', e.message); } finally { await close(); srv.close(); release(); } process.exit(0);
