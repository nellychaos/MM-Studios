// Scout Swing surface checks, every hole in a headless browser: node --experimental-websocket golf-v3/surface.test.mjs [--holes id,id]
//   1. water: no tree, bush or decor stands in water (a lake, pond or creek cell, or the sea past the far bounds: world.wetAt). Only
//      the water decor (reeds, shore stones, lily pads, ducks: userData.wetOk) may. Every instanced mesh has a name, so a new one is checked
//   1b. swing-props: the course furniture (tee sign, bench, ball washer, bin, yardage posts, the bench by the green: world.decor.props) stands
//      off the fairways, greens and fringes and out of the water (a bridge stands over it), so none sits in a landing area or on a putt's line
//   2. greens: the drawn ground (the 0.25 m green patch, world.greenGround) follows the true surface H.h on the green and fringe, away
//      from bunker, pot and water edges, within 1.5 cm; a ball, Scout and the putting camera placed on the green sit on that ground
//   2b. v7: the drawn bunkers (fine patches) follow the true surface in and round every bunker and pot, within 5 cm
//   3. the intro flyby looks at the green when it starts (not at a point behind it)
//   4. a holed ball rests in the cup with the depth test on (no x-ray through the green)
//   5. on a relief hole (Arvenwald) the camera at address stays above the hillside and sees the ball, on the tee, the fairways and the rough
// The sim is not changed by any of this: decor and the drawn ground are presentation only.
import { serve, launch } from '../tools/mechanics/cdp.mjs';
const argv = process.argv.slice(2), only = argv.includes('--holes') ? argv[argv.indexOf('--holes') + 1].split(',') : null;
const srv = await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
try {
  await page.size(390, 844); const url = srv.url + '/golf-v3/?fast&noloader&day=2026-11-01';
  await page.goto(url); await page.eval(`localStorage.setItem('ss.tut','1');localStorage.setItem('g3.guided','1')`); await page.goto(url);
  for (let i = 0; i < 240 && !(await page.eval('!!(window.V3 && V3.api && document.body.dataset.ready === "1")', 10000).catch(() => false)); i++) await sleep(500);
  const ids = only || (await page.eval('V3.api.holeIds().map(h => h.id)')).concat(['creek@T']); // creek@T: the Daily of 2026-11-01, third hole, where the ball sat under the green
  for (const id of ids) {
    await page.eval(`V3.api.startRound('practice', null, [${JSON.stringify(id)}])`, 30000); await sleep(800);
    const r = await page.eval(`(() => { const w = V3.api.world(), H = V3.api.H(), out = { wet: {}, unnamed: [], ground: { worst: 0, at: null, n: 0 } };
      // 1. water
      const M = new w.scene.matrixWorld.constructor();
      w.scene.traverse(o => { if (!o.isInstancedMesh || !o.visible) return; if (!o.name) { out.unnamed.push(o.geometry.type + '/' + o.count); return; } if (o.userData.wetOk || o.name === 'tree-shadows') return;
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); const e = M.elements, x = e[12], y = -e[14]; if (w.wetAt(x, y)) { const v = out.wet[o.name] || (out.wet[o.name] = [0, [Math.round(x), Math.round(y)]]); v[0]++; } } });
      // 2. the drawn green against H.h
      const gg = w.greenGround, G2 = gg && gg.userData.grid, P = gg && gg.geometry.attributes.position; if (!gg) { out.ground = null; return out; }
      const nx = Math.round((G2.x1 - G2.x0) / G2.step), Z = (i, j) => P.getY(j * (nx + 1) + i);
      const meshZ = (x, y) => { const fx = (x - G2.x0) / G2.step, fy = (y - G2.y0) / G2.step, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = Z(i, j), b = Z(i + 1, j), d = Z(i, j + 1), e = Z(i + 1, j + 1);
        return u + v <= 1 ? a + u * (b - a) + v * (d - a) : e + (1 - u) * (d - e) + (1 - v) * (b - e); };
      const g = H.green, hazard = (x, y) => { for (let a = 0; a < 8; a++) for (const rr of [.5, 1, 1.5]) { const q = H.surf(x + Math.cos(a * .785) * rr, y + Math.sin(a * .785) * rr); if (q === 'pot' || q === 'bunker' || q === 'water') return true; } return false; };
      for (let x = g.x - g.rx * 1.2; x <= g.x + g.rx * 1.2; x += .37) for (let y = g.y - g.ry * 1.2; y <= g.y + g.ry * 1.2; y += .37) { const s = H.surf(x, y); if ((s !== 'green' && s !== 'fringe') || x <= G2.x0 || x >= G2.x1 || y <= G2.y0 || y >= G2.y1 || hazard(x, y)) continue;
        const d = Math.abs(meshZ(x, y) - H.h(x, y)); out.ground.n++; if (d > out.ground.worst) { out.ground.worst = d; out.ground.at = [x, y]; } }
      out.meshZ = meshZ; window.__mz = meshZ; delete out.meshZ; return out; })()`, 120000);
    const pr = await page.eval(`(() => { const w = V3.api.world(), H = V3.api.H(), P = (w.decor && w.decor.props) || [], bad = [];
      for (const [x, y, k] of P) { if (k === 'bridge') continue; const s = H.surf(x, y); if (/fairway|green|fringe/.test(s) || w.wetAt(x, y)) bad.push(k + '@' + Math.round(x) + ',' + Math.round(y) + ':' + s); } return { n: P.length, bad }; })()`);
    ok(pr.n > 0 && !pr.bad.length, `${id}: the course furniture stands off the fairways, greens and water (${pr.n} pieces${pr.bad.length ? ': ' + pr.bad.join(' ') : ''})`);
    const wetN = Object.values(r.wet).reduce((a, v) => a + v[0], 0);
    ok(!wetN, `${id}: no tree, bush or decor in water${wetN ? ': ' + JSON.stringify(r.wet) : ''}`);
    ok(!r.unnamed.length, `${id}: every instanced mesh has a name${r.unnamed.length ? ': ' + r.unnamed.join(', ') : ''}`);
    ok(r.ground && r.ground.n > 200 && r.ground.worst <= .015, `${id}: the drawn green follows the true surface (${r.ground ? r.ground.n + ' points, worst ' + (r.ground.worst * 100).toFixed(1) + ' cm' + (r.ground.at ? ' at ' + r.ground.at.map(v => v.toFixed(1)) : '') : 'no green patch'})`);
    // the ball, Scout and the putting camera on the green: 12 spots spread over the green
    const b = await page.eval(`(async () => { const H = V3.api.H(), g = H.green, BR = .02135, out = []; const pts = [];
      for (let k = 0; k < 40 && pts.length < 12; k++) { const a = k * 2.39996, rr = Math.sqrt((k + .5) / 40) * .85, x = g.x + Math.cos(a) * g.rx * rr, y = g.y + Math.sin(a) * g.ry * rr; if (H.surf(x, y) === 'green' && Math.hypot(x - H.cup[0], y - H.cup[1]) > 1.5) pts.push([x, y]); }
      for (const [x, y] of pts) { V3.api.teleport(x, y); await new Promise(r => setTimeout(r, 60)); const z = __mz(x, y), by = V3.ball.position.y - BR, sc = V3.scout && V3.scout.root && V3.scout.root.parent ? V3.scout.root.position.y : null;
        out.push({ ball: by - z, scout: sc == null ? null : sc - __mz(V3.scout.root.position.x, -V3.scout.root.position.z), eye: V3.cam.position.y - H.h(V3.cam.position.x, -V3.cam.position.z) }); }
      return out; })()`, 60000).catch(e => ({ err: e.message }));
    if (b.err) ok(false, `${id}: placing the ball on the green: ${b.err}`);
    else { const wb = Math.max(...b.map(o => Math.abs(o.ball))), ws = Math.min(...b.filter(o => o.scout != null).map(o => o.scout));
      ok(b.length >= 8 && wb <= .015, `${id}: the ball sits on the drawn green (${b.length} spots, worst ${(wb * 100).toFixed(1)} cm)`);
      ok(!Number.isFinite(ws) || ws >= -.03, `${id}: Scout's feet are not under the drawn green (lowest ${(ws * 100).toFixed(1)} cm)`);
      const we = Math.min(...b.map(o => o.eye)); ok(we >= .5, `${id}: the putting camera stays above the drawn green (lowest ${we.toFixed(2)} m)`); }
    // 2b. v7 bunkers: the drawn bunker ground (the green patch near the green, world.bunkerGround elsewhere) follows the true surface H.h
    // inside every bunker and pot and on its face and lip, within 5 cm (a 1.75 m mesh missed the hollow by up to 40 cm; the mesh's triangles
    // and the sim's bilinear 0.25 m cells part by up to 4 cm on the steep green-side face of a links pot)
    const bk = await page.eval(`(() => { const w = V3.api.world(), H = V3.api.H(), out = { n: 0, worst: 0, at: null }, gg = w.greenGround, G2 = gg.userData.grid, P = gg.geometry.attributes.position;
      const zIn = (Pa, grid, x, y) => { const nx = Math.round((grid.x1 - grid.x0) / grid.step), fx = (x - grid.x0) / grid.step, fy = (y - grid.y0) / grid.step, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, o = grid.off || 0;
        const Z = (a, b) => Pa.getY(o + b * (nx + 1) + a), a0 = Z(i, j), b0 = Z(i + 1, j), d0 = Z(i, j + 1), e0 = Z(i + 1, j + 1); return u + v <= 1 ? a0 + u * (b0 - a0) + v * (d0 - a0) : e0 + (1 - u) * (d0 - e0) + (1 - v) * (b0 - e0); };
      const grids = [[P, G2]].concat(w.bunkerGround ? w.bunkerGround.userData.grids.map(q => [w.bunkerGround.geometry.attributes.position, q]) : []);
      for (const L of H.spec.layers) { if ((L.s !== 'bunker' && L.s !== 'pot') || L.x == null) continue; const R = Math.max(L.rx, L.ry) * 1.3 + 1.5;
        for (let x = L.x - R; x <= L.x + R; x += .37) for (let y = L.y - R; y <= L.y + R; y += .41) { const c = H.carveAt(x, y); if (c.depth < .02 && c.lip < .02) continue;
          const gr = grids.find(([, q]) => x > q.x0 + .01 && x < q.x1 - .01 && y > q.y0 + .01 && y < q.y1 - .01); if (!gr) { out.miss = (out.miss || 0) + 1; continue; }
          const d = Math.abs(zIn(gr[0], gr[1], x, y) - H.h(x, y)); out.n++; if (d > out.worst) { out.worst = d; out.at = [x, y]; } } }
      return out; })()`);
    ok(!bk.miss && (bk.n === 0 || bk.worst <= .05), `${id}: the drawn bunkers follow the true surface (${bk.n} points, worst ${(bk.worst * 100).toFixed(1)} cm${bk.at ? ' at ' + bk.at.map(v => v.toFixed(1)) : ''}${bk.miss ? ', ' + bk.miss + ' points on no fine patch' : ''})`);
    // 3. the flyby starts on the green (k just past 0.3 of the 5.5 s overview, ?fast is 4x)
    const look = await page.eval(`(() => { const H = V3.api.H(), g = H.green, t = .302 * 5.5 / 4, l = V3.api.camAt(t); return { d: Math.hypot(l[0] - g.x, l[1] - g.y), r: Math.max(g.rx, g.ry) }; })()`);
    ok(look.d <= look.r * 1.2, `${id}: the intro flyby looks at the green when it starts (${look.d.toFixed(1)} m from its centre, green radius ${look.r})`);
    // 4. a holed ball: in the cup, the depth test on
    const cup = await page.eval(`(() => { const H = V3.api.H(), c = H.cup; V3.api.inCup(true); const b = V3.ball, top = b.position.y + .02135 - H.h(c[0], c[1]); const r = { depth: b.material.depthTest, top, d: Math.hypot(b.position.x - c[0], -b.position.z - c[1]) }; V3.api.inCup(false); return r; })()`);
    ok(cup.depth === true && cup.d < .01 && cup.top > 0 && cup.top < .02, `${id}: a holed ball rests in the cup with the depth test on (top ${(cup.top * 100).toFixed(1)} cm over the rim, depthTest ${cup.depth})`);
    // 5. v6 relief holes (Arvenwald): at address on the tee, the fairways and the rough on the slopes beside them, the camera stays
    // above the hillside (the eye at least 1.2 m over the ground under it) and sees the ball (no ground between them)
    if (await page.eval('!!(V3.api.H().spec.relief)')) { const e = await page.eval(`(async () => { const H = V3.api.H(), P = [H.tee.slice()], out = [];
        for (const f of H.spec.fair) for (const p of f.pts) for (const dx of [0, f.w / 2 + 12, -(f.w / 2 + 12)]) P.push([p[0] + dx, p[1]]);
        for (const [x, y] of P) { if (!H.inBounds(x, y) || /water|ob|green/.test(H.surf(x, y))) continue; V3.api.teleport(x, y); await new Promise(r => setTimeout(r, 900));
          const c = V3.cam.position, ex = c.x, ey = -c.z, b = [x, y, H.h(x, y) + .3]; let blocked = 0; for (let k = 1; k < 20; k++) { const f = k / 20, px = ex + (b[0] - ex) * f, py = ey + (b[1] - ey) * f, pz = c.y + (b[2] - c.y) * f; if (pz < H.h(px, py) - .05) blocked++; }
          out.push({ at: [Math.round(x), Math.round(y)], eye: c.y - H.h(ex, ey), blocked }); }
        return out; })()`, 120000).catch(er => ({ err: er.message }));
      if (e.err) ok(false, `${id}: relief camera: ${e.err}`);
      else { const low = e.reduce((a, o) => o.eye < a.eye ? o : a, e[0]), bl = e.filter(o => o.blocked); ok(e.length >= 6 && low.eye >= 1.2, `${id}: the camera stays above the hillside at address (${e.length} spots, lowest ${low.eye.toFixed(2)} m at ${low.at})`);
        ok(!bl.length, `${id}: the camera sees the ball over the ground at address${bl.length ? ' (blocked at ' + bl.map(o => o.at).join(' ') + ')' : ''}`); } }
  }
  const errs = await page.eval('JSON.stringify(window.__errs || [])'); ok(errs === '[]' && !page.errors.length, 'no page errors ' + errs + ' ' + JSON.stringify(page.errors.slice(0, 3)));
} catch (e) { fail++; console.log('FAIL', e.message); } finally { close(); srv.close(); }
console.log(`${pass} passed, ${fail} failed (Swing surfaces)`); process.exit(fail ? 1 : 0);
