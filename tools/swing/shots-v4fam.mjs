import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/family/'; const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = s => page.eval(s), tab = id => ev(`document.querySelector('[data-tab="${id}"]').click()`), errs = async n => console.log(n, JSON.stringify(await ev('window.__errs')));
for (const [W, H, P] of [[390, 844, 'm'], [1440, 900, 'd']]) {
  try { await page.size(W, H); await page.goto(srv.url + '/golf-v3/?noapi&day=2026-10-27'); await ev(`localStorage.clear();localStorage.setItem('ss.tut','1')`); await page.goto(srv.url + '/golf-v3/?noapi&day=2026-10-27&cb=' + Date.now()); await sleep(3500);
    await page.shot(OUT + `swing-${P}-title.png`); await errs('title');
    await tab('practice'); await sleep(500); await page.shot(OUT + `swing-${P}-practice.png`);
    await ev(`document.querySelector('[data-seg="range"]').click()`); await sleep(300); await page.shot(OUT + `swing-${P}-range.png`);
    await tab('bag'); await sleep(400); await page.shot(OUT + `swing-${P}-bag.png`);
    await tab('you'); await sleep(400); await page.shot(OUT + `swing-${P}-you.png`); await errs('you');
    await tab('title'); await sleep(300); await ev(`document.querySelector('[data-play]').click()`); await sleep(1500); await ev(`document.getElementById('skip').click()`); await sleep(2500);
    await ev(`document.getElementById('bPause').click()`); await sleep(400); await page.shot(OUT + `swing-${P}-pause.png`); await ev(`document.querySelector('[data-resume]').click()`);
    // result: render the end screen from a sample record
    await ev(`SSUI.end({ rec: { total: 11, toPar: -1, strokes: [2, 4, 5], precision: { avg: 4.2 } }, R: V3.R, share: 'Scout Swing · x', holes: V3.R.holes.map(id => GolfHoles.hole(id)) })`); await sleep(800);
    await page.shot(OUT + `swing-${P}-result.png`); await errs('result');
    await ev(`document.querySelector('#ssres [data-menu]').click()`); await sleep(1500); await page.shot(OUT + `swing-${P}-back-title.png`); await errs('back');
  } catch (e) { console.log('ERR', e.message); } }
await close(); process.exit(0);
