// QA smoke: play full rounds headless (Daily on phone + desktop, Weekend 9 on desktop), check scorecard holes and page errors.
// node --experimental-websocket golf-v3/qa-smoke.mjs   (SWING_URL=<the game's address, for example a built site's /swing/> plays that build instead)
import { serve, launch } from '../tools/mechanics/cdp.mjs';
const srv = process.env.SWING_URL ? null : await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)), GAME = process.env.SWING_URL || srv.url + '/golf-v3/'; const sleep = ms => new Promise(r => setTimeout(r, ms));
const DAY = process.env.DAY || '2026-10-28'; let fail = 0;
const until = async (page, js, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } return false; };
async function round(name, w, h, mode, mobile) {
  const { page, close } = await launch();
  try {
    if (mobile) await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); else await page.size(w, h);
    const url = GAME + `?fast&noloader&day=${DAY}`; await page.goto(url); await page.eval('localStorage.clear()'); await page.goto(url);
    await until(page, `!document.getElementById('mms-load')&&document.body.dataset.ready==='1'`, 40000);
    if (mode === 'weekend') await page.eval(`(()=>{const b=document.getElementById('bWeek');if(b){b.click();return}location.search=(location.search?'&':'?')+'auto=weekend';location.reload()})()`);
    else await page.eval(`(()=>{const p=document.querySelector('#fam [data-play], #fam .mms-cta');if(p)p.click();else document.getElementById('bDaily').click()})()`);
    await sleep(600);
    const t0 = Date.now(), seen = [], late = [];
    for (let k = 0; k < 400 && Date.now() - t0 < 600000; k++) { const m = await page.eval('V3.mode'); if (m === 'end') break;
      if (m === 'card') { seen.push(await page.eval('V3.st&&V3.st.strokes')); const hi = await page.eval('V3.hi'), last = await page.eval('V3.hi+1>=V3.R.holes.length');
        await page.eval(`(window.__nx=document.getElementById('nx'))&&__nx.click()`); await sleep(300);
        // a late click: this card's button once more after the next hole is in. It must do nothing (it started a hole again: a skipped hole,
        // or from the card before the last "reading 'sd_'" past the end of the round, the site smoke about one run in several)
        if (!last && await until(page, `V3.hi===${hi + 1}`, 20000)) { await page.eval(`window.__nx&&__nx.click()`); await sleep(300); const now = await page.eval('V3.hi');
          if (now !== hi + 1) late.push(`card of hole ${hi + 1}: a late click on its button moved the round to hole ${now + 1}`); }
        continue; }
      if (m === 'overview') { await page.eval(`document.getElementById('skip').click()`); await sleep(300); continue; }
      if ((m === 'aim' || m === 'putt') && !(await page.eval('V3.busy'))) { await page.eval(`(()=>{const h=V3.api.H(),d=Math.hypot(h.cup[0]-V3.st.ball[0],h.cup[1]-V3.st.ball[1]),c=GolfSim.CLUBS.find(c=>c.id===V3.club),l=GolfSim.SURF[h.surf(...V3.st.ball)].pow||1;
        V3.api.play(0,c.id==='P'?Math.min(1,Math.sqrt(d*1.12/GolfRules.puttMax(d))):Math.min(1,Math.min(d,V3.target)/(c.carry*l)*.97))})()`); await sleep(300); await until(page, '!V3.busy||V3.mode==="card"||V3.mode==="end"', 15000); continue; }
      await sleep(200); }
    const r = await page.eval(`(()=>({mode:V3.mode,n:V3.R&&V3.R.holes.length,res:V3.res,strokes:V3.rec&&V3.rec.strokes,total:V3.rec&&V3.rec.total,card:((document.getElementById('ssres')||document.getElementById('card')).innerText||'').replace(/\\s+/g,' ').slice(0,400),errs:__errs}))()`);
    const ok = r.mode === 'end' && r.strokes && r.strokes.length === r.n && r.strokes.every(s => s > 0) && r.errs.length === 0 && page.errors.length === 0 && late.length === 0;
    if (!ok) fail++;
    console.log(ok ? 'ok  ' : 'FAIL', name, mode, JSON.stringify({ holes: r.n, strokes: r.strokes, perHoleAtCard: seen, total: r.total, errs: r.errs.concat(page.errors, late) }));
    console.log('     card:', r.card);
    await page.shot(`${SHOTS}/qa-${name}-${mode}.png`);
  } catch (e) { fail++; console.log('FAIL', name, mode, e.message); } finally { close(); }
}
import fs from 'fs'; import os from 'os'; // shots go to /workspace/mm-studios-shots where it exists, else the temp folder (OUT overrides)
const SHOTS = process.env.OUT || (fs.existsSync('/workspace') ? '/workspace/mm-studios-shots' : os.tmpdir() + '/mm-studios-shots'); fs.mkdirSync(SHOTS, { recursive: true });
await round('desktop', 1440, 900, 'daily', false);
await round('phone', 390, 844, 'daily', true);
if (!process.env.QUICK) await round('desktop', 1440, 900, 'weekend', false);
console.log(fail ? `${fail} failed` : 'all passed'); if (srv) srv.close(); process.exit(fail ? 1 : 0);
