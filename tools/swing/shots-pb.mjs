import { serve, launch } from '../mechanics/cdp.mjs';
const OUT = '/workspace/mm-studios-shots/golf-v4-pb/'; const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = s => page.eval(s), tab = id => ev(`document.querySelector('[data-tab="${id}"]').click()`), errs = async n => console.log(n, JSON.stringify(await ev('window.__errs')));
const seed = `(()=>{const ids=V3.api.holeIds(); ids.forEach((h,i)=>{ if (h.course==='scout') SSPB.hole(h.id, h.par + [0,-1,1,0,2,-1,0,1,0][i%9], 'course'); else if (h.course==='saltmarsh' && i%3) SSPB.hole(h.id, h.par+1, 'daily'); else if (i%4===0) SSPB.hole(h.id, h.par, 'practice'); });
  const sc=ids.filter(h=>h.course==='scout'); SSPB.round(sc.map(h=>h.id), sc.reduce((a,h)=>a+h.par,0)+1); })()`;
for (const [W, H, P] of [[390, 844, 'm'], [1440, 900, 'd']]) {
  try { await page.size(W, H); await page.goto(srv.url + '/golf-v3/?noapi&day=2026-10-27'); await ev(`localStorage.clear();localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + '/golf-v3/?noapi&day=2026-10-27&cb=' + Date.now()); await sleep(7000);
    await ev(seed); await tab('practice'); await sleep(500); await page.shot(OUT + `${P}-freeplay.png`);
    await ev(`document.querySelector('[data-seg="range"]').click()`); await sleep(300); await page.shot(OUT + `${P}-range.png`);
    await tab('you'); await sleep(400); await page.shot(OUT + `${P}-you.png`); await errs('you');
    await tab('practice'); await sleep(300); await ev(`document.querySelector('[data-seg="course"]').click()`); await sleep(300); await ev(`document.querySelector('[data-c="scout"]').click()`); await sleep(3500);
    await page.shot(OUT + `${P}-intro.png`); console.log('chip', await ev(`(document.getElementById('hPB')||{}).outerHTML`));
    // hole out one under the best: the per-hole card with PB, then the round card with dots
    await ev(`(()=>{const h=V3.api.H(); V3.st.strokes=SSPB.best(h.id)-1; V3.st.picked=false; })()`); await ev(`V3.api.holeDone ? V3.api.holeDone() : 0`);
    await ev(`(()=>{const h=V3.api.H(); SSUI.holeOut(h, {strokes: SSPB.best(h.id)-1}, 'course'); document.getElementById('card').classList.add('on'); })()`); await sleep(900); await page.shot(OUT + `${P}-card.png`);
    await ev(`(()=>{const hs=V3.R.holes.map(id=>GolfHoles.hole(id)), st=hs.map(h=>h.par-1+(Math.random()<.5?1:0)); st[0]=SSPB.best(hs[0].id); SSUI.end({ rec: { total: st.reduce((a,b)=>a+b,0), toPar: st.reduce((a,b)=>a+b,0)-hs.reduce((a,h)=>a+h.par,0), strokes: st }, R: V3.R, share: 'x', holes: hs }); })()`); await sleep(800);
    await page.shot(OUT + `${P}-result.png`); await errs('result');
  } catch (e) { console.log('ERR', e.message); } }
await close(); process.exit(0);
