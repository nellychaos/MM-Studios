import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/family/'; const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = s => page.eval(s), tab = id => ev(`(()=>{const b=document.querySelector('[data-tab="${id}"]');if(!b)return 'nf';b.click();return 'ok'})()`);
const G = process.env.G || 'smash,sixes';
for (const [W, H, P] of [[390, 844, 'm'], [1440, 900, 'd']]) {
  for (const [g, url] of [['smash', '/smash/?noapi'], ['sixes', '/sixes/prototype/?noapi']].filter(x => G.includes(x[0]))) {
    try { await page.size(W, H); await page.goto(srv.url + url); await sleep(9000); await page.shot(OUT + `${g}-${P}-title.png`);
      console.log(g, P, await ev(`[...document.querySelectorAll('[data-tab]')].map(b=>b.dataset.tab).join()`));
      for (const t of ['practice', 'you', 'settings', 'board', 'boards']) { const r = await tab(t); if (r === 'ok') { await sleep(1200); await page.shot(OUT + `${g}-${P}-${t}.png`); } }
    } catch (e) { console.log('ERR', g, e.message); } } }
await close(); process.exit(0);
