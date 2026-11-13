// swing-wildlife: frames of the wildlife for a look (not deployed). Loads a hole, lists its groups, then steps the wildlife frame by
// frame (window.__wildDt holds the game's own step) while a ball comes down beside a group, and saves one JPEG a frame.
//   OUT=dir HOLE=sm1 GROUP=0 FRAMES=150 DT=0.05 W=1280 H=720 [CAM=x,y,z,tx,ty,tz] [STILLS=1] node tools/swing/shots-wildlife.mjs
// Then: ffmpeg -framerate 20 -i OUT/f%03d.jpg ... for a GIF. Takes the heavy lock (~/.mms-heavy.lock), one headless Chrome.
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs'; import { heavyLock } from '../regress/lock.mjs';
const OUT = process.env.OUT || './wildlife-shots/', HOLE = process.env.HOLE || 'sm1', GI = +(process.env.GROUP || 0), FR = +(process.env.FRAMES || 150), DT = +(process.env.DT || .05);
const WW = +(process.env.W || 1280), HH = +(process.env.H || 720); fs.mkdirSync(OUT, { recursive: true });
const release = await heavyLock('shots-wildlife');
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const jpg = async f => { const r = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); fs.writeFileSync(f, Buffer.from(r.data, 'base64')); };
const raf = `new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`;
try { await page.size(WW, HH); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26&cb=' + Date.now()); await sleep(2500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1200);
  for (const id of HOLE.split(',').slice(1)) { // a list: stills of every hole but the last, then the last one as below
    await page.eval(`V3.R.holes = ${JSON.stringify([id])}; V3.api.startHole(0)`); await sleep(2500);
    console.log(id, JSON.stringify(await page.eval(`(() => { const F = V3.api.world().flock; return F ? F.groups.map(f => f.sp + ' ' + f.kind + ' ' + f.members.length + ' ' + f.home.map(v => v.toFixed(0))) : null; })()`)), JSON.stringify(page.errors.slice(-3)));
    await page.eval(`window.__devcam = null`); await sleep(1500); await jpg(OUT + `still-${id}.jpg`); }
  await page.eval(`V3.R.holes = ${JSON.stringify([HOLE.split(',')[0]])}; V3.api.startHole(0)`); await sleep(2500);
  const info = await page.eval(`(() => { const F = V3.api.world().flock; if (!F) return null; return { n: F.count(), groups: F.groups.map(f => ({ sp: f.sp, kind: f.kind, n: f.members.length, mode: f.mode, home: f.home.map(v => +v.toFixed(1)) })) }; })()`);
  console.log(HOLE, JSON.stringify(info));
  const st = await page.eval(`(() => { const r = window.__g3R.info.render; return { calls: r.calls, tris: r.triangles }; })()`); console.log('render', JSON.stringify(st));
  if (process.env.STILLS) { await page.eval(`window.__devcam = null`); await sleep(800); await jpg(OUT + `still-${HOLE}-tee.jpg`); }
  if (process.env.REAL && info && info.groups[GI]) { // a real shot at the group from where the ball lies, in the game's own cameras (real time)
    await page.eval(`(() => { const F = V3.api.world().flock, f = F.groups[${GI}], b = V3.st.ball, c = f.members.reduce((a, m) => [a[0] + m.p[0] / f.members.length, a[1] + m.p[1] / f.members.length], [0, 0]); V3.api.setClub(process_club = '${process.env.CLUB || 'D'}', true); V3.aim = Math.atan2(c[0] - b[0], c[1] - b[1]) * 180 / Math.PI; return c; })()`.replace('process_club = ', ''));
    await sleep(1500); await jpg(OUT + 'r-address.jpg'); page.eval(`V3.api.play(${process.env.OFF || 0}, ${process.env.P || .92})`).catch(() => {});
    const t0 = Date.now(); let k = 0; while (Date.now() - t0 < (+process.env.SECS || 12) * 1000) { await jpg(OUT + `r${String(k++).padStart(3, '0')}.jpg`); await sleep(+process.env.EVERY || 90); }
    console.log('real frames', k, JSON.stringify(await page.eval(`V3.api.world().flock.groups.map(f => f.mode + ':' + f.members.filter(b => b.st === 'fly' || b.st === 'take').length)`)), JSON.stringify(await page.eval('V3.st.ball')));
  } else if (info && info.groups[GI]) { const g = info.groups[GI];
    // the camera: from the tee side of the group, low, looking at it (or CAM)
    const cam = process.env.CAM ? process.env.CAM.split(',').map(Number) : await page.eval(`(() => { const H = V3.api.H(), h = ${JSON.stringify(g.home)}, t = H.tee, dx = h[0] - t[0], dy = h[1] - t[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const cx = h[0] - ux * 24 + uy * 8, cy = h[1] - uy * 24 - ux * 8, gz = H.h(h[0], h[1]); return [cx, H.h(cx, cy) + 3.2, -cy, h[0] + ux * 10, gz + 6.5, -(h[1] + uy * 10)]; })()`);
    await page.eval(`window.__devcam = ${JSON.stringify(cam)}; window.__wildDt = 0`); await sleep(600);
    // the ball: comes down from behind the camera over the group and lands 4 m short of its nearest bird
    const path = await page.eval(`(() => { const F = V3.api.world().flock, f = F.groups[${GI}], H = V3.api.H(), t = H.tee, c = f.members.reduce((a, b) => [a[0] + b.p[0] / f.members.length, a[1] + b.p[1] / f.members.length], [0, 0]);
      const dx = c[0] - t[0], dy = c[1] - t[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, land = [c[0] - ux * 4, c[1] - uy * 4], P = [];
      for (let k = 0; k <= 40; k++) { const u = k / 40, x = land[0] - ux * (1 - u) * 60, y = land[1] - uy * (1 - u) * 60, z = H.h(x, y) + (1 - u) * 26; P.push([x, y, z]); }
      for (let k = 1; k <= 12; k++) { const u = k / 12, x = land[0] + ux * u * 9, y = land[1] + uy * u * 9; P.push([x, y, H.h(x, y) + Math.abs(Math.sin(u * 3.1)) * .8 * (1 - u)]); } return P; })()`);
    let t = 0; for (let k = 0; k < FR; k++) { const b = k >= 20 && k - 20 < path.length ? path[k - 20] : null, prev = b && k > 20 ? path[k - 21] : b;
      await page.eval(`(() => { const F = V3.api.world().flock; ${b ? `V3.ball.position.set(${b[0]}, ${b[2]} + .021, ${-b[1]}); V3.ball.visible = true; F.ball(${prev[0]}, ${prev[1]}, ${prev[2]}); F.ball(${b[0]}, ${b[1]}, ${b[2]});` : ''}
        window.__wildDt = ${DT}; F.step(${DT}, ${t}, V3.cam); window.__wildDt = 0; })()`); t += DT; await page.eval(raf); await jpg(OUT + `f${String(k).padStart(3, '0')}.jpg`);
      if (k % 25 === 0) console.log('frame', k, JSON.stringify(await page.eval(`V3.api.world().flock.groups.map(f => f.mode + ':' + f.members.filter(b => b.st === 'fly' || b.st === 'take').length)`))); } }
  console.log('errors', JSON.stringify(page.errors.slice(0, 10)));
} catch (e) { console.log('ERR', e.message); } finally { close(); srv.close && srv.close(); release(); } process.exit(0);
