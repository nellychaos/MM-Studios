import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v4-ui/'; fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = s => page.eval(s), click = sel => ev(`(()=>{const e=[...document.querySelectorAll('#scr button,#scr .course,#scr .set,#card button,#hud button,#tut button')].find(b=>b.textContent.trim().startsWith(${JSON.stringify(sel)})||b.getAttribute('aria-label')===${JSON.stringify(sel)});if(!e)return 'nf';e.click();return 'ok'})()`);
const errs = async n => console.log(n, JSON.stringify(await ev('window.__errs')));
for (const [W, H, P] of (process.env.ONLY === 'd' ? [[1440, 900, 'd']] : [[390, 844, 'm'], [1440, 900, 'd']])) {
  try { await page.size(W, H); await page.goto(srv.url + '/golf-v3/?noapi&day=2026-10-27'); await ev(`localStorage.clear()`); await page.goto(srv.url + '/golf-v3/?noapi&day=2026-10-27&cb=' + Date.now()); await sleep(2500);
    await page.shot(OUT + P + '-01-title.png'); await errs('title');
    await click('Play'); await sleep(300); await page.shot(OUT + P + '-02-modes.png');
    await click('Free play'); await sleep(300); await page.shot(OUT + P + '-03-courses.png'); await click('‹') ; await click('Practice'); await sleep(300); await page.shot(OUT + P + '-04-practice.png');
    await click('Back'); await click('Back'); await sleep(200); await click('⛳'); await sleep(300); await page.shot(OUT + P + '-05-bag.png');
    await page.goto(srv.url + '/golf-v3/?noapi&day=2026-10-27&unlock=all&cb=' + Date.now()); await sleep(2000); await click('⛳'); await sleep(200);
    await ev(`[...document.querySelectorAll('.set')][1].click()`); await sleep(300); await page.shot(OUT + P + '-06-bag-unlocked.png'); console.log(P, 'set', await ev('V3.set+" "+location.search'));
    await ev(`[...document.querySelectorAll('.set')][0].click()`); await ev(`localStorage.removeItem('ss.unlockAll')`);
    await click('Back'); await click('⚙'); await sleep(200); await click('Units'); await click('Left-handed'); await page.shot(OUT + P + '-07-settings.png');
    await click('Back'); await click('Play'); await click('Daily'); await sleep(1500); await ev(`document.getElementById('skip').click()`); await sleep(2500);
    await page.shot(OUT + P + '-08-tut1-hud.png'); await errs('round');
    await ev(`V3.api.target(${W / 2}, ${H * .35})`); await sleep(500); await page.shot(OUT + P + '-09-tut2.png'); console.log(P, 'tut', await ev(`document.getElementById('tut').textContent`));
    await click('Pause'); await sleep(300); await page.shot(OUT + P + '-10-pause.png'); await click('Resume');
    await ev(`V3.api.play(0, .9)`); await sleep(9000); console.log(P, 'after', await ev(`V3.mode+' '+document.getElementById('tut').className+' '+document.getElementById('dPin').textContent`));
    // finish the round fast: hole out each hole via the test hook
    await ev(`(async()=>{ for(let k=0;k<60&&V3.R;k++){ if(V3.mode==='card'){document.getElementById('nx')&&document.getElementById('nx').click(); await new Promise(r=>setTimeout(r,1500)); continue;} if(document.body.dataset.card==='end')break; if(V3.mode==='overview'){document.getElementById('skip').click();} if(V3.mode==='aim'||V3.mode==='putt'){ const h=V3.api.H(); V3.st.ball=[h.cup[0]+.4,h.cup[1]]; V3.api.address(); await new Promise(r=>setTimeout(r,300)); V3.api.setClub('P',true); await V3.api.play(-90+ (Math.atan2(-.4,0)*180/Math.PI) - V3.aim + 90, .08);} await new Promise(r=>setTimeout(r,600)); } })()`);
    await sleep(25000); await page.shot(OUT + P + '-11-end.png'); console.log(P, 'end', await ev(`document.body.dataset.card+' '+(document.getElementById('card').textContent||'').slice(0,120)`)); await errs('end');
    await page.goto(srv.url + '/golf-v3/?noapi&day=2026-10-27&cb=' + Date.now()); await sleep(2000); await click('Play'); await click('Practice'); await ev(`document.querySelector('.hb').click()`); await sleep(1500); await ev(`document.getElementById('skip').click()`); await sleep(2000);
    await page.shot(OUT + P + '-12-practice-round.png'); await errs('practice');
    await ev(`localStorage.setItem('ss.lefty','0');localStorage.setItem('ss.units','m')`);
  } catch (e) { console.log('ERR', e.message); } }
await close(); process.exit(0);
