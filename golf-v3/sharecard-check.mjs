// Track 2 check (share card + tee preview): node --experimental-websocket golf-v3/sharecard-check.mjs [outdir]
// Renders the share card for a 3, 9 and 18-hole round, opens a Free play round on Augusta to see the tee mini-map and the elevation badge,
// shows the round-complete card with its Share card thumbnail, and fails on any page error.
import fs from 'node:fs';
import { serve, launch } from '../tools/mechanics/cdp.mjs';
const OUT = process.argv[2] || '/tmp/swing-sharecard'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); c ? pass++ : fail++; };
const until = async (js, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } return false; };
try {
  await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?fast&nosw&day=2026-12-02'); await until(`!document.getElementById('mms-load')`, 30000);
  ok(await until(`document.body.dataset.ready==='1'`, 30000), 'the game loads');
  for (const [n, ids] of [[3, ['au2', 'au3', 'au4']], [9, 'au1 au2 au3 au4 au5 au6 au7 au8 au9'.split(' ')], [18, 'auf1 auf2 auf3 auf4 auf5 auf6 auf7 auf8 auf9 au1 au2 au3 au4 au5 au6 au7 au8 au9'.split(' ')]]) {
    const r = await page.eval(`(async()=>{const S=await import('./ui/sharecard.js'),HO=window.GolfHoles,hs=${JSON.stringify(ids)}.map(id=>HO.hole(id));
      const st=hs.map((h,i)=>h.par+[-1,0,1,0,-2,2,0,-1,0,1,0,0,-1,3,0,0,-1,0][i%18]);
      const c=await S.render({holes:hs.map((h,i)=>({par:h.par,no:${n === 9 ? 'i+10' : 'i+1'}})),strokes:st,title:${JSON.stringify(n === 3 ? 'Amen Corner' : n === 9 ? 'Augusta National · Back 9' : 'Augusta National · Full 18')},sub:'Wed 2 Dec 2026',precision:{avg:6.4},dist:window.SSfD});
      return {w:c.width,h:c.height,url:c.toDataURL('image/png')};})()`);
    fs.writeFileSync(`${OUT}/scorecard-${n}.png`, Buffer.from(r.url.split(',')[1], 'base64')); ok(r.w === 2400 && r.h === 1260, `the ${n}-hole card renders at ${r.w} x ${r.h}`); }
  // the tee preview on a Free play round of Augusta's back nine (Camellia: about 27 m down)
  await page.eval(`(document.getElementById('fam').classList.add('hide'),V3.api.startRound('course',null,'au1 au2 au3 au4 au5 au6 au7 au8 au9'.split(' ')),1)`);
  await until(`V3.mode==='overview'`, 10000); await page.eval(`document.getElementById('skip').click()`); ok(await until(`V3.mode==='aim'&&!V3.busy`, 10000), 'the round reaches the tee');
  ok(await until(`document.getElementById('ssMap')&&document.getElementById('ssMap').classList.contains('ok')&&getComputedStyle(document.getElementById('ssMap')).display==='block'`, 8000), 'the mini-map shows at address');
  const badge = await page.eval(`(document.getElementById('hElev')||{}).textContent`); ok(/↓ 2\d m/.test(badge || ''), 'the elevation badge on Camellia: ' + badge);
  const ov = await page.eval(`(()=>{const m=document.getElementById('ssMap').getBoundingClientRect(),hits=['swz','club','pad','tip'].map(id=>document.getElementById(id)).filter(Boolean).filter(e=>{const r=e.getBoundingClientRect();return r.width&&getComputedStyle(e).display!=='none'&&!(r.right<m.left||r.left>m.right||r.bottom<m.top||r.top>m.bottom)}).map(e=>e.id);return hits.join(',')})()`);
  ok(!ov, 'the mini-map overlaps none of the swing zone, the club panel, the strike pad or the tip ' + ov);
  await page.shot(`${OUT}/tee-phone.png`);
  await page.eval(`document.getElementById('ssMap').click()`); await sleep(500); ok(await page.eval(`document.getElementById('ssMap').classList.contains('big')&&/to the pin/.test(document.querySelector('#ssMap .i').textContent)`), 'a tap opens the yardage book'); await page.shot(`${OUT}/tee-phone-big.png`);
  await page.eval(`document.getElementById('ssMap').click()`);
  await page.size(1280, 800); await sleep(800); await page.shot(`${OUT}/tee-desktop.png`);
  // the round-complete card with the share card
  await page.eval(`(()=>{const HO=window.GolfHoles,hs=V3.R.holes.map(id=>HO.hole(id)),st=hs.map((h,i)=>h.par+[0,-1,0,1,0,0,-1,2,0][i]);
    SSUI.end({rec:{strokes:st,putts:st.map(()=>2),total:st.reduce((a,b)=>a+b,0),toPar:st.reduce((a,s,i)=>a+s-hs[i].par,0),precision:{avg:5.2,shots:20,best:1}},R:V3.R,share:'Scout Swing · test\\nTotal',holes:hs,daily:null,ranked:false});return 1})()`);
  ok(await until(`(()=>{const i=document.querySelector('[data-sharecard] img');return i&&!i.hidden&&i.naturalWidth===2400})()`, 8000), 'the round-complete card shows the share card thumbnail');
  await page.size(390, 844); await sleep(600); await page.shot(`${OUT}/result-phone.png`);
  ok(page.errors.length === 0, 'no page errors ' + JSON.stringify(page.errors.slice(0, 5)));
} catch (e) { ok(false, 'threw: ' + e.message); } finally { close(); srv.close && srv.close(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
