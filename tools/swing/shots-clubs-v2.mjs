// Scout Swing club pictures, in play and in the previews (swing-clubs, 2026-11-13). A throwaway headless Chrome on this repo.
//   OUT=dir node --experimental-websocket tools/swing/shots-clubs-v2.mjs
//   SETS=starter,tour-blade  CLUBS=D,7i  ONLY=head,game,body,card,bag   (each optional)
// For each set and club: the head at address from the face side and from the back (a long lens on the game's own camera), the game's
// camera crop round the club, Scout face-on at the top, impact and the finish (D, 7i, P), the beauty card (two moments of its turn)
// and the bag screen. Desktop 1280x800 at DPR 2. Pictures only: nothing is checked.
import { serve, launch } from '../mechanics/cdp.mjs';
import fs from 'node:fs';
const OUT = (process.env.OUT || './club-shots') + '/'; fs.mkdirSync(OUT, { recursive: true });
const SETS = (process.env.SETS || 'starter,tour-blade,gold-forged').split(','), CL = (process.env.CLUBS || 'D,3W,5W,4i,7i,PW,SW,P').split(',');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, want = k => !ONLY || ONLY.includes(k);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch();
const clipShot = async (file, x, y, w, h) => { const r = await page.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width: w, height: h, scale: 1 } }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); };
try {
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
  await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  for (const set of SETS) {
    await page.goto(srv.url + `/golf-v3/?auto=weekend&day=2026-10-26&set=${set}&cb=${Date.now()}`); await sleep(1500);
    await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`);
    for (let i = 0; i < 100 && !(await page.eval('!!(window.V3&&V3.scout&&V3.scout.ready&&V3.scout.ballW)')); i++) await sleep(100);
    await sleep(1500);
    // the HUD and the tips off: only the 3D view
    await page.eval(`(()=>{const s=document.createElement('style');s.textContent='body>*:not(#stage):not(#clubCard){visibility:hidden!important}';s.id='shotcss';document.head.append(s)})()`);
    for (const c of CL) {
      const put = c === 'P';
      await page.eval(`(()=>{const s=V3.scout;s.set='${set}';s.place(s.ballW,s.dir[0],s.dir[1],${put},'${c}');s.pose(0)})()`); await sleep(300);
      // the head's frame in world space: f toward the target, n toward the toe (away from Scout), the head origin (heel, leading edge)
      const g = JSON.parse(await page.eval(`JSON.stringify((()=>{const s=V3.scout,h=s.clubHead.getWorldPosition(new s.root.position.constructor()),L=Math.hypot(s.dir[0],s.dir[1]);return {h:[h.x,h.y,h.z],f:[s.dir[0]/L,s.dir[1]/L]}})())`));
      const [hx, hy, hz] = g.h, [fx, fz] = g.f, nx = -fz, nz = fx, cx = hx + nx * .045, cz = hz + nz * .045, cy = hy + .02;
      const cam = (p, t, fov) => page.eval(`(()=>{window.__devcam=${JSON.stringify([...p, ...t])};V3.cam.fov=${fov};V3.cam.updateProjectionMatrix()})()`);
      if (want('head')) { await page.eval(`V3.api.world().scene.traverse(o=>{if(o.isMesh&&o.geometry&&(o.geometry.type==='SphereGeometry'||o.geometry.type==='CircleGeometry')&&o.geometry.parameters.radius<.05&&o.parent===V3.api.world().scene){o.userData.v=o.visible;o.visible=false}})`);   // the ball off for the head close-ups
        await cam([cx + fx * .8 + nx * 1.05, cy + .62, cz + fz * .8 + nz * 1.05], [cx, cy, cz], 8); await sleep(350); await page.shot(OUT + `${set}-${c}-head-face.png`);
        await cam([cx - fx * 1.0 + nx * .85, cy + .5, cz - fz * 1.0 + nz * .85], [cx, cy, cz], 8); await sleep(350); await page.shot(OUT + `${set}-${c}-head-back.png`);
      }
      await page.eval(`(()=>{window.__devcam=null;V3.cam.fov=innerWidth<innerHeight?64:46;V3.cam.updateProjectionMatrix()})()`);
      await page.eval(`V3.api.world().scene.traverse(o=>{if(o.userData.v!==undefined){o.visible=o.userData.v;delete o.userData.v}})`);
      if (want('game')) { await sleep(500);   // the game's own camera at address, cropped round the club
        const sp = JSON.parse(await page.eval(`JSON.stringify((()=>{const s=V3.scout,V=s.root.position.constructor,p=s.clubHead.getWorldPosition(new V()).project(V3.cam);return [(p.x+1)/2*innerWidth,(1-p.y)/2*innerHeight]})())`));
        const w = 420, h = 420, x = Math.max(0, Math.min(1280 - w, sp[0] - w / 2)), y = Math.max(0, Math.min(800 - h, sp[1] - h * .62)); await clipShot(OUT + `${set}-${c}-game.png`, x, y, w, h); }
      if (want('body') && ['D', '7i', 'P'].includes(c)) {
        const bx = hx - nx * .5, bz = hz - nz * .5;
        for (const [pn, ph] of put ? [['address', 0], ['back', -1], ['through', 1]] : [['top', -1], ['impact', 0], ['finish', 1]]) {
          await page.eval(`V3.scout.pose(${ph})`); await cam([bx + nx * 4.4 + fx * .3, 1 + hy, bz + nz * 4.4 + fz * .3], [bx, hy + .55, bz], 26); await sleep(350); await clipShot(OUT + `${set}-${c}-body-${pn}.png`, 290, 0, 700, 800); }
        await page.eval(`V3.scout.pose(0)`); await page.eval(`(()=>{window.__devcam=null;V3.cam.fov=46;V3.cam.updateProjectionMatrix()})()`);
      }
      if (want('card')) {   // the club picker's beauty card: two moments of its turn
        await page.eval(`V3.scout.beauty('${c}','${set}',60000)`); await sleep(400);
        const r = JSON.parse(await page.eval(`JSON.stringify(document.getElementById('clubCard').getBoundingClientRect())`));
        await clipShot(OUT + `${set}-${c}-card-a.png`, r.x, r.y, r.width, r.height); await sleep(1300); await clipShot(OUT + `${set}-${c}-card-b.png`, r.x, r.y, r.width, r.height);
        await page.eval(`document.getElementById('clubCard').style.opacity=0`);
      }
    }
  }
  if (want('bag')) {   // the bag screen (Practice, Your bag), every set owned
    await page.goto(srv.url + `/golf-v3/?day=2026-10-26&cb=${Date.now()}`); await sleep(3500);
    await page.eval(`(()=>{const R=window.MMStudiosRewards;try{const r=R&&R.forGame?R.forGame('swing'):null}catch(e){}})()`);
    await page.eval(`(()=>{const b=[...document.querySelectorAll('button,[role=tab],a')].find(e=>/practice/i.test(e.textContent));b&&b.click()})()`); await sleep(800);
    await page.eval(`(()=>{const b=document.querySelector('[data-bag]');b&&b.click()})()`); await sleep(1500);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: false }); await sleep(1500); await page.shot(OUT + `bag-phone.png`);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
  }
  if (page.errors.length) console.log('page errors:', page.errors.slice(0, 5));
} catch (e) { console.log('ERR', e.message); } finally { close(); srv.close(); }
process.exit(0);
