// QA live session: Daily (full), Free play (full course), Practice (a few shots + re-tee) against BASE (default: production).
// BASE=http://... node --experimental-websocket golf-v3/qa-live.mjs   (LOCAL=1 serves the working copy instead)
import { serve, launch } from '../tools/mechanics/cdp.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = process.env.LOCAL ? await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)) : null;
const BASE = srv ? srv.url : (process.env.BASE || 'https://mm-golf-preview.vercel.app'); let fail = 0;
const until = async (page, js, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } return false; };
const click = (page, sel, txt) => page.eval(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>!${JSON.stringify(txt || '')}||b.textContent.trim().startsWith(${JSON.stringify(txt || '')}));if(!b)return false;b.click();return true})()`);
const shoot = page => page.eval(`(()=>{const h=V3.api.H(),d=Math.hypot(h.cup[0]-V3.st.ball[0],h.cup[1]-V3.st.ball[1]),c=GolfSim.CLUBS.find(c=>c.id===V3.club),l=GolfSim.SURF[h.surf(...V3.st.ball)].pow||1;
  V3.api.play(0,c.id==='P'?Math.min(1,Math.sqrt(d*1.12/GolfRules.puttMax(d))):Math.min(1,Math.min(d,V3.target)/(c.carry*l)*.97))})()`);
async function playOut(page, maxShots = 400, stopAfter = Infinity) { const seen = []; let shots = 0; const t0 = Date.now();
  for (let k = 0; k < 2000 && Date.now() - t0 < 900000; k++) { const m = await page.eval('V3.mode'); if (m === 'end') break;
    if (m === 'card') { seen.push(await page.eval('V3.st&&V3.st.strokes')); if (!(await click(page, '#nx'))) await click(page, '#scr button, #card button'); await sleep(300); continue; }
    if (m === 'overview') { await click(page, '#skip'); await sleep(300); continue; }
    if ((m === 'aim' || m === 'putt') && !(await page.eval('V3.busy'))) { if (shots >= stopAfter) break; await shoot(page); shots++; await sleep(300); await until(page, '!V3.busy||V3.mode==="card"||V3.mode==="end"', 15000); continue; }
    await sleep(200); }
  return { seen, shots }; }
async function open(page) { await page.size(1440, 900); const url = BASE + '/golf-v3/?fast'; await page.goto(url); await page.eval('localStorage.clear();sessionStorage.clear()'); await page.goto(url);
  const loaded = await until(page, `!document.getElementById('mms-load')&&document.body.dataset.ready==='1'`, 40000);
  return { loaded, loadMs: await page.eval('window.MMStudiosInfra.loadMs||null') }; }
async function net(page) { return page.eval(`performance.getEntriesByType('resource').filter(e=>e.responseStatus>=400&&!/\\/api\\//.test(e.name)).map(e=>e.responseStatus+' '+e.name)`); }
async function session(name, fn) { const { page, close } = await launch();
  try { const o = await open(page); const r = await fn(page);
    const info = await page.eval(`({mode:V3.mode,errs:__errs,warm:V3.warmMs??null,clips:!!window.__scoutClips,scout:!!(V3.scout&&V3.scout.ready),lowfx:/lowfx/.test(location.search),noapi:/noapi/.test(location.search)})`);
    const bad = await net(page); const errs = info.errs.concat(page.errors);
    const ok = o.loaded && r.ok && !errs.length && !bad.length; if (!ok) fail++;
    console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify({ ...o, ...r, ...info, errs, bad }));
    await page.shot(`/workspace/mm-studios-shots/live-${name}.png`);
  } catch (e) { fail++; console.log('FAIL', name, e.message); } finally { close(); } }
import fs from 'fs'; fs.mkdirSync('/workspace/mm-studios-shots', { recursive: true });
console.log('BASE', BASE);
await session('daily', async page => { await click(page, '#scr button', 'Play'); await sleep(300); await click(page, '#scr button', 'Daily'); await sleep(500);
  const p = await playOut(page); const r = await page.eval(`({n:V3.R&&V3.R.holes.length,strokes:V3.rec&&V3.rec.strokes,card:(document.getElementById('card').innerText||'').replace(/\\s+/g,' ').slice(0,200)})`);
  return { ok: (await page.eval('V3.mode')) === 'end' && r.strokes && r.strokes.length === r.n, ...p, ...r }; });
await session('free', async page => { await click(page, '#scr button', 'Play'); await sleep(300); await click(page, '#scr button', 'Free play'); await sleep(300);
  const c = await click(page, '#scr .course'); await sleep(500); const p = await playOut(page);
  const r = await page.eval(`({mode:V3.R&&V3.R.mode,n:V3.R&&V3.R.holes.length,strokes:V3.rec&&V3.rec.strokes})`);
  return { ok: c && (await page.eval('V3.mode')) === 'end' && r.n === 9 && r.strokes && r.strokes.length === 9, ...p, ...r }; });
await session('practice', async page => { await click(page, '#scr button', 'Play'); await sleep(300); await click(page, '#scr button', 'Practice'); await sleep(300);
  const c = await click(page, '#scr .hb'); await sleep(500); const p = await playOut(page, 400, 3);
  const before = await page.eval('V3.st&&V3.st.strokes'); const re = await page.eval(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/Re-tee/.test(b.textContent));if(b){b.click();return true}return false})()`); await sleep(1200);
  const r = await page.eval(`({rmode:V3.R&&V3.R.mode,mode:V3.mode,after:V3.st&&V3.st.strokes})`);
  return { ok: c && r.rmode === 'practice' && p.shots >= 1, retee: re, before, ...p, ...r }; });
console.log(fail ? `${fail} failed` : 'all passed'); if (srv) srv.close(); process.exit(fail ? 1 : 0);
