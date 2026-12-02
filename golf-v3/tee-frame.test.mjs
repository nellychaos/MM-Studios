// Scout Swing tee framing, every hole in a headless browser: node --experimental-websocket golf-v3/tee-frame.test.mjs [--holes id,id]
// At the address on the tee (aim mode, the camera settled), Scout and the ball are in the frame on a phone (390 x 844) and a desktop
// (1280 x 800): Scout's box (feet to the top of the head, a body width either side) and the ball project inside the screen, on a phone the feet
// and the ball above the bottom 15 % (the club card and the swing pad across the screen); on a desktop (controls at the side) inside a 2.5 % margin. v6: the big-drop tees of Arvenwald tilted Scout out of the frame.
import { serve, launch } from '../tools/mechanics/cdp.mjs';
const argv = process.argv.slice(2), only = argv.includes('--holes') ? argv[argv.indexOf('--holes') + 1].split(',') : null;
const srv = await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
for (const [W, H, dev] of [[390, 844, 'phone'], [1280, 800, 'desktop']]) { const { page, close } = await launch(); // a fresh browser per screen size
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 }); const url = srv.url + '/golf-v3/?fast&noloader&day=2026-11-01&d=' + dev;
    await page.goto(url); await page.eval(`localStorage.setItem('ss.tut','1');localStorage.setItem('g3.guided','1')`); await page.goto(url + 'x');
    for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1" && V3.scout && V3.scout.root)', 10000).catch(() => false)); i++) await sleep(500);
    const ids = only || await page.eval('V3.api.holeIds().map(h => h.id)');
    for (const id of ids) {
      await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}]); document.getElementById('fam').classList.add('hide')`, 30000); await sleep(1500);
      await page.eval(`document.getElementById('skip') && document.getElementById('skip').click()`); await sleep(1200);
      // the camera has settled (swing-qa-drops, 2026-12-02): on a slow headless box one frame can span two 250 ms polls, so the old 'same position
      // twice' test measured mid-glide. Wait for the address (aim, not busy), then for the camera's position and rotation and Scout's position to
      // hold for 5 polls in a row (1.5 s), up to 20 s
      for (let k = 0; k < 80 && !(await page.eval(`V3.mode === 'aim' && !V3.busy`)); k++) await sleep(250);
      for (let k = 0, last = '', same = 0; k < 66 && same < 5; k++) { const p = await page.eval('[...V3.cam.position.toArray(), ...V3.cam.quaternion.toArray(), ...V3.scout.root.position.toArray()].map(v => v.toFixed(3)).join()');
        same = p === last ? same + 1 : 0; last = p; await sleep(300); }
      const r = await page.eval(`(() => { const c = V3.cam, s = V3.scout.root, b = V3.ball.position, v = c.position.clone(), out = { pts: [] }; c.updateMatrixWorld();
        const P = (x, y, z, k) => { v.set(x, y, z).project(c); out.pts.push([k, +v.x.toFixed(3), +v.y.toFixed(3), v.z < 1]); };
        const sx = s.position.x, sy = s.position.y, sz = s.position.z; for (const [dx, dz] of [[.45, 0], [-.45, 0], [0, .45], [0, -.45]]) { P(sx + dx, sy, sz + dz, 'feet'); P(sx + dx, sy + 1.25, sz + dz, 'head'); }
        P(b.x, b.y, b.z, 'ball'); out.mode = document.body.dataset.mode; return out; })()`);
      const bad = r.pts.filter(([k, x, y, front]) => !front || Math.abs(x) > 1 || y > 1 || y < -1 || ((k === 'feet' || k === 'ball') && y < (W < 700 ? -.7 : -.95)));
      ok(r.mode === 'aim' && !bad.length, `${dev} ${id}: Scout and the ball in frame at the tee (${r.mode}${bad.length ? '; out: ' + bad.map(q => q.slice(0, 3).join(' ')).join(', ') : ''})`); process.stderr.write('.'); }
    ok(!page.errors.length, dev + ': no page errors ' + JSON.stringify(page.errors.slice(0, 3)));
  } catch (e) { fail++; console.log('FAIL', dev, e.message); } finally { await close(); } }
srv.close();
console.log(`${pass} passed, ${fail} failed (Swing tee framing)`); process.exit(fail ? 1 : 0);
