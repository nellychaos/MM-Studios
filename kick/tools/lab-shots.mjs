// Lab screenshots: every scenario at a set time, dry and wet, desktop and phone. node --experimental-websocket kick/tools/lab-shots.mjs [outdir]
import { serve, launch } from '../../tools/mechanics/cdp.mjs';
import fs from 'fs';
const out = process.argv[2] || '/tmp/lab', srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
const plan = [['sprint', 0, 4.4], ['cut', 0, 3.6], ['cut', 1, 3.6], ['stop', 0, 6], ['shuffle', 0, 2.5], ['race', 0, 5], ['receive', 0, 1.0], ['receive', 0, 3], ['pass', 0, 12], ['pass', 1, 12], ['bounce', 0, 5], ['freekick', 0, 1.6], ['shapes', 7, 2], ['shapes', 5, 2], ['shapes', 9, 2], ['tilt', 0, 5]];
for (const [w, h, tag] of [[1280, 800, 'desk'], [390, 844, 'phone']]) { await page.size(w, h); await page.goto(srv.url + '/kick/lab.html'); await sleep(600);
  for (const [k, wet, t] of (tag === 'phone' ? [...plan.slice(0, 3), ['shapes', 7, 2]] : plan)) { await page.eval(k === 'shapes' ? `__lab.shapes(${wet})` : k === 'tilt' ? `(__lab.set('race', 0), document.getElementById('tilt').click())` : `__lab.set('${k}', ${wet})`); const txt = await page.eval(`__lab.run(${t})`); await page.eval(`document.getElementById('slow').checked=true`); await sleep(60);
    const f = `${out}/lab-${tag}-${k}${k === 'shapes' ? '-' + wet : wet ? '-wet' : ''}${plan.filter(q => q[0] === k && q[1] === wet).length > 1 ? '-t' + t : ''}.png`; if (k === 'tilt') setTimeout(() => {}, 0); await page.shot(f); console.log(f, JSON.stringify(txt.split('\n')[1])); } }
await close(); srv.close && srv.close(); process.exit(0);
