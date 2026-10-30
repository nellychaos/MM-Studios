// v5 live check at 390x844 (not deployed): flag laid down is still, green read chip+grid on a putt, PB after a hole, no page errors.
// URL=https://... (default production) or LOCAL=1. OUT dir for shots.
import { serve, launch } from '../tools/mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v5b-live/'; fs.mkdirSync(OUT, { recursive: true });
const srv = process.env.LOCAL ? await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)) : null, BASE = srv ? srv.url : (process.env.URL || 'https://mm-golf-preview.vercel.app');
const sleep = ms => new Promise(r => setTimeout(r, ms)); const { page, close } = await launch(); let fail = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fail++; };
const until = async (js, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } return false; };
try {
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const u = BASE + '/golf-v3/?day=2026-10-26&cb=' + Date.now(); await page.goto(u); await page.eval(`localStorage.clear();sessionStorage.clear();localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(u);
  ok(await until(`!document.getElementById('mms-load')&&document.body.dataset.ready==='1'`, 45000), 'loads (loader gone, first frame)');
  await page.shot(OUT + '01-title.png');
  await page.eval(`document.querySelector('#fam [data-play],#fam .mms-cta').click()`); await until(`V3.mode==='overview'||V3.mode==='aim'`, 8000);
  await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); ok(await until(`V3.mode==='aim'&&!V3.busy`, 10000), 'Tee off -> address');
  // onto the green ~3 m from the cup: putt mode, flag out (inside 7 m)
  await page.eval(`(()=>{const h=V3.api.H(),c=h.cup;for(const a of [0,1.6,3.1,4.7])for(let r=3;r<5;r+=.5){const x=c[0]+Math.sin(a)*r,y=c[1]-Math.cos(a)*r;if(h.surf(x,y)==='green'){V3.api.teleport(x,y);return}}})()`);
  ok(await until(`V3.mode==='putt'&&!V3.busy`, 8000), 'putt mode on the green');
  await sleep(2500);
  const chip = await page.eval(`(()=>{const e=document.getElementById('gread');return e?{d:e.style.display,t:e.innerText.replace(/\\n/g,' / ')}:null})()`);
  ok(chip && chip.d !== 'none' && chip.t.length > 2, 'green read chip shows: ' + JSON.stringify(chip));
  const grid = await page.eval(`(()=>{const w=V3.api.world();let g=w.grid&&w.grid.visible;w.scene.traverse(o=>{if(o.isMesh&&o.visible&&o.material&&o.material.uniforms&&o.material.uniforms.uA)g=true});return !!g})()`);
  ok(grid, 'green read grid/flow visible');
  const fl = async () => page.eval(`(()=>{const w=V3.api.world(),f=w.flag,c=w.flagCloth;if(!f)return null;c.updateMatrixWorld(true);const p=c.geometry.attributes.position.array;let s=0;for(let i=0;i<p.length;i+=7)s+=p[i]*(i%13+1);const m=c.matrixWorld.elements;return {out:!!f.userData.out,fo:+(f.userData.fo||0).toFixed(2),sig:+(s+m[12]*3+m[13]*5+m[14]*7+m[0]+m[5]).toFixed(5)}})()`);
  await until(`(V3.api.world().flag.userData.fo||0)>=.99`, 15000); await sleep(800); const f1 = await fl(); await sleep(700); const f2 = await fl(); await sleep(700); const f3 = await fl();
  ok(f1 && f1.out && f1.sig === f2.sig && f3.fo >= .99 && f2.sig === f3.sig, 'flag laid out and still: ' + JSON.stringify([f1, f2, f3]));
  await page.shot(OUT + '02-green-read-flag-out.png');
  // finish the hole -> card with PB
  for (let k = 0; k < 40; k++) { const m = await page.eval('V3.mode'); if (m === 'card' || m === 'end') break;
    if ((m === 'aim' || m === 'putt') && !(await page.eval('V3.busy'))) { await page.eval(`(()=>{const h=V3.api.H(),d=Math.hypot(h.cup[0]-V3.st.ball[0],h.cup[1]-V3.st.ball[1]),c=GolfSim.CLUBS.find(c=>c.id===V3.club),l=GolfSim.SURF[h.surf(...V3.st.ball)].pow||1;
      V3.api.play(0,c.id==='P'?Math.min(1,Math.sqrt(d*1.12/GolfRules.puttMax(d))):Math.min(1,d/(c.carry*l)*.97))})()`); await sleep(300); await until(`!V3.busy||V3.mode==="card"`, 20000); console.log("     shot", m, await page.eval(`JSON.stringify([V3.club,V3.st.strokes,V3.st.done,V3.mode,Math.hypot(V3.api.H().cup[0]-V3.st.ball[0],V3.api.H().cup[1]-V3.st.ball[1]).toFixed(1)])`)); continue; } await sleep(250); }
  ok(await until(`V3.mode==='card'`, 10000), 'hole finished -> card'); await sleep(1500);
  const pb = await page.eval(`(()=>{const c=document.getElementById('hPB'),t=document.querySelector('#card h2');return {chip:c?{hidden:c.hidden,t:c.textContent}:null,card:t?t.innerText:'',store:Object.keys(JSON.parse(localStorage.getItem('ss.pb.v1')||'{}')).length}})()`);
  ok(pb.chip && !pb.chip.hidden && /Best|Range/.test(pb.chip.t) && pb.store > 0, 'PB shows after a hole: ' + JSON.stringify(pb));
  await page.shot(OUT + '03-hole-card-pb.png');
  await page.eval(`document.getElementById('nx')&&document.getElementById('nx').click()`); await until(`V3.mode==='overview'||V3.mode==='aim'`, 10000); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(2500);
  // hole 2 played for real from the tee: the HUD 'Shot n' / to-par figures against the scorecard
  const hudBad = [];
  for (let k = 0; k < 40; k++) { const m = await page.eval('V3.mode'); if (m === 'card' || m === 'end') break;
    if ((m === 'aim' || m === 'putt') && !(await page.eval('V3.busy'))) {
      const hs = await page.eval(`JSON.stringify([document.getElementById('hStroke').textContent,document.getElementById('hTot').textContent,V3.st.strokes,V3.res.reduce((a,r)=>a+r,0)])`), [shot, tot, n, tp] = JSON.parse(hs);
      if (shot !== 'Shot ' + (n + 1) && !(await page.eval('V3.st.done')) || tot !== (tp ? (tp > 0 ? '+' : '') + tp : 'E')) hudBad.push(hs);
      await page.eval(`(()=>{const h=V3.api.H(),d=Math.hypot(h.cup[0]-V3.st.ball[0],h.cup[1]-V3.st.ball[1]),c=GolfSim.CLUBS.find(c=>c.id===V3.club),l=GolfSim.SURF[h.surf(...V3.st.ball)].pow||1;
      V3.api.play(0,c.id==='P'?Math.min(1,Math.sqrt(d*1.12/GolfRules.puttMax(d))):Math.min(1,d/(c.carry*l)*.97))})()`); await sleep(300); await until('!V3.busy||V3.mode==="card"', 20000);
      console.log("     h2 shot", await page.eval(`JSON.stringify([V3.club,V3.st.strokes,V3.mode,Math.hypot(V3.api.H().cup[0]-V3.st.ball[0],V3.api.H().cup[1]-V3.st.ball[1]).toFixed(1)])`)); continue; } await sleep(250); }
  ok(await until(`V3.mode==='card'`, 10000), 'hole 2 played from the tee -> card'); await sleep(1200);
  const c2 = await page.eval(`JSON.stringify({card:document.querySelector('#card p').innerText,shot:document.getElementById('hStroke').textContent,tot:document.getElementById('hTot').textContent,res:V3.res,st:V3.st.strokes,par:V3.api.H().par})`); console.log('     h2 card', c2);
  ok(hudBad.length === 0, 'HUD shot/to-par matched every address ' + hudBad.join(' '));
  await page.shot(OUT + '05-hole2-card.png');
  const hp = await page.eval(`(()=>{const c=document.getElementById('hPB');return c?{hidden:c.hidden,t:c.textContent}:null})()`);
  console.log('     next hole HUD chip:', JSON.stringify(hp)); await page.shot(OUT + '04-hole2-hud.png');
  const errs = (await page.eval('window.__errs||[]')).concat(page.errors); ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
} catch (e) { fail++; console.log('FAIL', e.message); } finally { close(); if (srv) srv.close(); }
console.log(fail ? fail + ' failed' : 'all passed'); process.exit(fail ? 1 : 0);
