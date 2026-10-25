// Sixes camera check (Nelson 2026-10-26: "the camera got stuck in overhead after a four"; "the camera of a ball behind scout reverses
// 180 degrees, which is a bit disorienting"). The game's own page in a throwaway headless Chrome; a page bot bats round the wicket (aim
// 0, 40, 90, 135, -45, -90, -135, 165 deg from straight) so balls go behind the wicket and to the rope. Two rules:
//   delivery: at every release the camera is the batting view (main.js cam.view 'base'), not a read, far-end or overview view
//   turn:     after contact, the view's direction (its yaw, the aim on the ground) never turns more than 60 deg within 0.5 s, cuts included
//   settle:   from 2.5 s after a hit ball is dead, the camera is back on the batting view ('settle'), not a read view, until the next ball
// It lists every four and six: the view and yaw at the next release. --real: the title's Play (a real innings) instead of ?demo; the
// bot calls the next ball 4 s after each dead ball (the settle rule needs the wait). --phone: 375 x 812, touch. --check: exit 1 when a rule breaks.
// node tools/mechanics/sixes/camcheck.mjs [--seconds 180] [--real] [--phone] [--reduce] [--check] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const secs = +(opt('seconds') || 180), real = argv.includes('--real'), phone = argv.includes('--phone'), jsonAt = opt('json');

// the page bot: the demo bot's plan (main.js demoBot) with the aim going round the wicket; in a real innings it also calls the next ball
const BOT = `(REAL => { const G = window.__G, Sim = window.ScoutSim, AIM = [0, 40, 90, 135, -45, -90, -135, 165]; let S0 = null, plan = null, n = 0, doneAt = null;
  const rec = window.__ccRec = [];
  const tick = () => { const S = G.S, C = window.__getC(), cam = window.__CAM;
    if (S && S !== S0) { S0 = S; plan = null; doneAt = null; n++; }
    if (REAL && S && S.phase === 'runup' && !plan && S.tick === 0) { const foot = S.d.variation === 'short' ? 'back' : 'front', sp = 0.9, A = AIM[n % 8] * Math.PI / 180, ax = Math.sin(A), ay = -Math.cos(A);
      const P = G.predFor(foot === 'front' ? 1 : -1, { ax, ay, speed: sp }), reach = foot === 'back' ? C.horiz.reach : C.vert.reach;
      if (P && P.cross) { plan = { tick: Math.round(P.cross.tick - Sim.swingDur(C, sp, Sim.batKit(C)) * C.hz), ax, ay, sp }; window.__sixesSend({ type: 'foot', v: foot }); window.__sixesSend({ type: 'shift', v: P.cross.x - C.batX - ax * reach }); } }
    if (REAL && plan && S.phase !== 'done' && !S.bat.swing && S.tick >= plan.tick) window.__sixesSend({ type: 'swing', ax: plan.ax, ay: plan.ay, speed: plan.sp, loft: 0 });
    if (REAL && S && S.phase === 'done') { if (doneAt == null) doneAt = performance.now(); else if (performance.now() - doneAt > 4000 && window.__newBall) { doneAt = 1e18; window.__newBall(); } }
    if (S && cam && rec.length < 100000) rec.push([performance.now() / 1000, n, S.phase, S.tick >= S.releaseTick ? 1 : 0, S.hit ? 1 : 0, cam.view || 'base', Math.atan2(cam.tgt[0] - cam.eye[0], cam.tgt[1] - cam.eye[1]) * 57.3, (S.result && S.result.how) || '', S.result ? S.result.runs : null]);
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return true; })`;

const srv = await serve(ROOT, {}), ch = await launch();
try {
  if (phone) { await ch.page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 3, mobile: true }); await ch.page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
  else await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html' + (real ? '' : '?demo'));
  const until = async (expr, ms) => { for (let i = 0; i < ms / 300 && !(await ch.page.eval(`!!(${expr})`)); i++) await new Promise(r => setTimeout(r, 300)); };
  if (real) { await until("window.__scoutMenu && window.__scoutMenu.state.screen === 'title' && document.querySelector('[data-play]')", 60000);
    await ch.page.eval("document.querySelector('[data-play]').click()"); await until("window.__scoutMenu.state.screen === 'play' && window.__sceneReady && window.__sceneReady() && window.__G.S", 120000); }
  else await until('window.__G && window.__sceneReady && window.__sceneReady() && window.__CAM', 60000);
  if (argv.includes('--reduce')) await ch.page.eval("document.documentElement.setAttribute('data-mms-motion', 'reduce')");
  await ch.page.eval(`${BOT}(${real})`);
  await new Promise(r => setTimeout(r, secs * 1000));
  const R = await ch.page.eval('window.__ccRec', 300000), balls = new Map(); for (const r of R) { if (!balls.has(r[1])) balls.set(r[1], []); balls.get(r[1]).push(r); }
  const wrap = d => ((d + 540) % 360) - 180, fails = [], deliveries = [], turns = [], boundaries = [];
  const list = [...balls.values()];
  list.forEach((L, bi) => { const rel = L.find(r => r[3] === 1); if (rel) deliveries.push(rel[5]); if (rel && rel[5] !== 'base') fails.push(`ball ${rel[1]}: the ${rel[5]} view at the release`);
    // the most the yaw turns within 0.5 s from the contact to the next release
    const i0 = L.findIndex(r => r[4] === 1); if (i0 < 0) return; const nx = list[bi + 1], span = L.slice(i0).concat(nx ? nx.slice(0, nx.findIndex(r => r[3] === 1) + 1) : []);
    let worst = 0; for (let i = 0; i < span.length; i++) for (let j = i + 1; j < span.length && span[j][0] - span[i][0] <= 0.5; j++) worst = Math.max(worst, Math.abs(wrap(span[j][6] - span[i][6])));
    turns.push(Math.round(worst)); if (worst > 60) fails.push(`ball ${L[0][1]}: the view turned ${Math.round(worst)} deg within 0.5 s (${[...new Set(span.map(r => r[5]))].join('>')})`);
    const d0 = L.find(r => r[2] === 'done'); if (d0) { const late = L.filter(r => r[2] === 'done' && r[0] - d0[0] > 2.5 && r[5] !== 'settle' && r[5] !== 'base'); if (late.length) fails.push(`ball ${L[0][1]}: the ${late[0][5]} view ${(late[0][0] - d0[0]).toFixed(1)} s after the dead ball`); }
    const how = L[L.length - 1][7]; if (/FOUR|SIX/.test(how)) boundaries.push({ ball: L[0][1], how, views: [...new Set(span.map(r => r[5]))].join('>'), nextRelease: nx && nx.find(r => r[3] === 1) ? nx.find(r => r[3] === 1)[5] : 'none yet' }); });
  const res = { real, phone, seconds: secs, balls: list.length, deliveries: deliveries.length, nonBaseAtRelease: deliveries.filter(v => v !== 'base').length, worstTurnDeg: Math.max(0, ...turns), turnsOver60: turns.filter(t => t > 60).length, boundaries, fails: fails.slice(0, 20), pageErrors: ch.page.errors.slice(0, 5) };
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res, null, 1));
  if (argv.includes('--check')) { console.log(fails.length || res.pageErrors.length ? 'FAIL Sixes camera: ' + fails.length + ' rule breaks' : 'PASS Sixes camera: the batting view at every release; no turn over 60 deg in 0.5 s'); process.exitCode = fails.length || res.pageErrors.length ? 1 : 0; }
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
