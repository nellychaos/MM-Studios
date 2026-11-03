// Scout Swing course light: the same hole and views on each course, phone and desktop, for golf-v3/art/COURSES.md (before and after).
// A throwaway headless Chrome and a static server on free ports (tools/mechanics/cdp.mjs), both closed at the end.
//   node --experimental-websocket golf-v3/art/course_shots.mjs --root <checkout> --out <dir> [--device phone|desktop] [--hole <id>]
// Shots: <out>/<hole>-<view>-<device>.png, view = address (Scout at the ball, the game's own camera) | green (38 m short of the cup, 7 m up). Draw calls go to <out>/calls.json.
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch } from '../../tools/mechanics/cdp.mjs';
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const ROOT = path.resolve(opt('root', '.')), OUT = path.resolve(opt('out', 'golf-v3/art/shots')), DEV = opt('device', null), ONE = opt('hole', null);
// one par 3 per course (the green shows from the tee) and one longer hole: Longwater, Saltmarsh, Heron Pines
const HOLES = ['lakeside', 'longwater', 'sm2', 'sm4', 'hp2', 'hp9'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
const callsAt = path.join(OUT, 'calls.json'), calls = fs.existsSync(callsAt) ? JSON.parse(fs.readFileSync(callsAt, 'utf8')) : {};
const srv = await serve(ROOT), { page, close } = await launch();
const until = async (js, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await page.eval(js)) return true; } catch (e) { /* loading */ } await sleep(150); } return false; };
const shot = async name => { const r = await page.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64')); };
try {
  for (const dev of ['phone', 'desktop']) { if (DEV && DEV !== dev) continue;
    const P = dev === 'phone' ? { width: 375, height: 812, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };
    await page.send('Emulation.setDeviceMetricsOverride', P); await page.send('Emulation.setTouchEmulationEnabled', { enabled: dev === 'phone', maxTouchPoints: 5 });
    for (const id of HOLES) { if (ONE && ONE !== id) continue;
      await page.goto(srv.url + '/golf-v3/?noloader&day=2026-10-26'); await until(`document.body.dataset.ready==='1' && window.V3 && V3.api`, 40000);
      await page.eval(`localStorage.setItem('g3.guided', '1'); V3.api.startRound('weekend', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`);
      await until(`V3.mode==='overview'`, 15000); await sleep(800); await page.eval(`document.getElementById('skip').click()`); await until(`V3.mode==='aim' && !V3.busy`, 15000); await sleep(2200);
      await shot(`${id}-address-${dev}`);
      calls[`${id}-${dev}`] = await page.eval(`(() => { const r = window.__g3R; return r ? { calls: r.info.render.calls, tris: r.info.render.triangles } : null; })()`);
      // the green: a free camera 38 m short of the cup on the line from the tee, 7 m up, looking at the cup (the read of the green)
      await page.eval(`(() => { const h = V3.api.H(), t = h.tee, c = h.cup, d = Math.hypot(c[0] - t[0], c[1] - t[1]), ux = (c[0] - t[0]) / d, uy = (c[1] - t[1]) / d; V3.api.free(c[0] - ux * 38, c[1] - uy * 38, 7, c[0], c[1], .5); })()`);
      await sleep(1500); await shot(`${id}-green-${dev}`);
    }
  }
} finally { fs.writeFileSync(callsAt, JSON.stringify(calls, null, 1)); console.log('errors:', page.errors.filter(e => !/api|404|405|health/i.test(e)).slice(0, 4).join(' || ') || 'none'); close(); srv.close(); process.exit(0); }
