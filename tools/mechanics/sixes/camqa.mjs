// Sixes camera and ball readability QA (Nelson's polish batch, item 7). The demo innings in the game's own page (a throwaway headless
// Chrome) with the demo bot changed so every situation comes up: the aim goes round the wicket (0, 40, 90, 135, -45, -90, -135, 165 deg
// from straight), every third ball is lofted, the swing is up to 70 ms early or late, two balls in five are 0.13 m off the line (edges
// and nicks), and every fourth ball the bot
// keeps calling runs (run-outs, throws). Each frame, through the game's own projection (main.js proj) and the ball mesh:
//   the ball in frame (2 percent margin), its size on screen (px), hidden behind a player (a nearer cast member's box covers it), under
//   the UI (the HUD's drawn rects; 'drag', the swing's invisible input zone round the batter, does not count), and its contrast against the ground round it (sampled from the canvas: the WCAG luminance ratio and the
//   CIE76 colour difference, delta E; a red ball on green grass differs in hue more than in luminance)
//   (a covered ball counts only when the x-ray shells, app3d.js xrayShells, do not draw it)
//   the camera: its view (main.js cam.view), the yaw of its aim, cuts (the eye jumping over 4 m and over 15 percent of its distance
//   to the target in one frame)
// Per ball the situation (four, six, edge, catch, run-out, throw, short ball, leave or miss, other) and these rules:
//   delivery  the ball in frame from the release to the contact (or past the stumps); the batting view at the release
//   play      from 0.6 s after the contact to the dead ball: the ball and its fielder in frame (90 percent of frames); a catch: the
//             catcher in frame at the catch; a run-out or a throw: the stumps the throw goes to in frame when it arrives
//   snap      no turn of the view over 60 deg within 0.5 s (to the next release); at most 2 cuts from the contact to the next ball's cut back
//   ball      on screen at least 3 px wide while it is in play and in frame
// --venue <id>: a ground (nets, subcontinent, english, aussie, village, bridgetown). --phone: 375 x 812, touch. --frames <dir>: one frame
// per situation (0.6 s after the contact) as jpg. --check: exit 1 when a rule breaks.
// --edges: every ball off the line by 0.08 to 0.17 m either side (thin and thick edges, inside and outside), the edges listed with
// their thinness, side, result and the fielder; the same rules apply to them.
// node tools/mechanics/sixes/camqa.mjs [--seconds 180] [--venue aussie] [--phone] [--edges] [--frames dir] [--check] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const argv = process.argv.slice(2), ROOT = (i => (i >= 0 ? path.resolve(argv[i + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')))(argv.indexOf('--root')), /* --root: serve another checkout (the before, read only) */ opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const secs = +(opt('seconds') || 180), venue = opt('venue'), phone = argv.includes('--phone'), framesDir = opt('frames'), jsonAt = opt('json');
let mainJs = fs.readFileSync(path.join(ROOT, 'sixes/prototype/main.js'), 'utf8');
const swap = (a, b) => { if (!mainJs.includes(a)) throw new Error('the demo bot moved: update camqa.mjs (' + a.slice(0, 40) + ')'); mainJs = mainJs.replace(a, b); };
swap("ax = foot === 'back' ? -1 : 0.35, ay = foot === 'back' ? -0.2 : -1,",
  "A = [0, 40, 90, 135, -45, -90, -135, 165][(window.__qaN = (window.__qaN || 0) + 1) % 8] * Math.PI / 180, ax = Math.sin(A), ay = -Math.cos(A),");
swap("plan = { tick: Math.round(P.cross.tick - Sim.swingDur(C, sp, Sim.batKit(C)) * C.hz), ax, ay, sp };",
  "plan = { tick: Math.round(P.cross.tick - Sim.swingDur(C, sp, Sim.batKit(C)) * C.hz + ((window.__qaR = ((window.__qaR || 11) * 16807) % 2147483647) / 2147483647 * 2 - 1) * 0.07 * C.hz), ax, ay, sp };");
swap("loft: url.has('demoloft') ? 1 : 0 })", "loft: window.__qaN % 3 === 0 ? 1 : 0 })");
swap("G.shift = P.cross.x - C.batX - ax * reach;", argv.includes('--edges') ? "G.shift = P.cross.x - C.batX - ax * reach + [0.08, 0.10, 0.12, 0.14, 0.17, -0.08, -0.11, -0.14][window.__qaN % 8];" : "G.shift = P.cross.x - C.batX - ax * reach + (window.__qaN % 5 === 2 ? 0.13 : window.__qaN % 5 === 4 ? -0.13 : 0);"); // two balls in five a little off the line: edges and nicks

const REC = `(() => { const G = window.__G, E = window.__sixesEnv, cam = window.__CAM, rec = window.__qa = { F: [], balls: [], shots: {} }; let S0 = null, n = -1, lastGo = 0, tHit = null, sample = 0;
  const cv = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], sc = document.createElement('canvas'); sc.width = sc.height = 40; const sg = sc.getContext('2d', { willReadFrequently: true });
  const lab = (r, g, b) => { const f = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }, R = f(r), G2 = f(g), B2 = f(b), X = (R * 0.4124 + G2 * 0.3576 + B2 * 0.1805) / 0.95047, Y = R * 0.2126 + G2 * 0.7152 + B2 * 0.0722, Z = (R * 0.0193 + G2 * 0.1192 + B2 * 0.9505) / 1.08883, h = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))]; };
  const lum = (r, g, b) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const tick = now => { const S = G.S; if (!S || !E) { requestAnimationFrame(tick); return; } const C = E.C(), W = innerWidth, H = innerHeight;
    if (S !== S0) { if (S0) rec.balls.push(info(S0)); S0 = S; n++; tHit = null; }
    if (S.hit && S.phase !== 'done' && n % 4 === 1 && window.__sixesSend) { if (tHit == null) tHit = now; if (now - tHit > 100 && now - lastGo > 150) { window.__sixesSend({ type: 'run', call: 'go' }); lastGo = now; } }
    const pr = (x, y, z) => { const p = E.proj(x, y, z); return p[2] < 0 ? null : [p[0], p[1], p[2]]; }, inF = (p, m = 0.02) => !!p && p[0] > W * m && p[0] < W * (1 - m) && p[1] > H * m && p[1] < H * (1 - m);
    const B = S.ball, bp = pr(B.x, B.y, Math.max(0.03, B.z)), bm = window.__ballMesh, r = bm ? 0.036 * bm.scale.x : 0.06, px = bp ? 2 * r * cam.k / bp[2] : 0;
    // hidden: a nearer cast member's box (0.7 m wide, 1.5 m tall) covers the ball; the one holding it (within 1 m) does not count
    let hid = false; if (bp) { const A = (window.__actorsDbg ? window.__actorsDbg().actors : []); for (const a of A) { if (!a.vis) continue; const ax = a.x, ay = -a.y; if (Math.hypot(ax - B.x, ay - B.y) < 1) continue;
      const f = pr(ax, ay, 0), h = pr(ax, ay, 1.5); if (!f || !h || f[2] > bp[2] - 0.5) continue; const hw = 0.35 * cam.k / f[2]; if (bp[0] > f[0] - hw && bp[0] < f[0] + hw && bp[1] > h[1] && bp[1] < f[1]) { hid = true; break; } } }
    if (hid && bm && bm.children.some(m => m.visible && m.material && m.material.depthFunc >= 5)) hid = false; // the x-ray shells draw it through the player (app3d xrayShells)
    let ui = false; if (bp) { const R = (window.__ssOverlayRects ? window.__ssOverlayRects() : []).concat(window.__ssControlRects ? window.__ssControlRects() : []); for (const q of R) if (q.id !== 'drag' && bp[0] > q.x0 && bp[0] < q.x1 && bp[1] > q.y0 && bp[1] < q.y1) { ui = q.id || 'ui'; break; } }
    // contrast: the ball's middle against a ring outside its outline, from the 3D canvas
    let con = null; if (bp && inF(bp) && px >= 4 && (sample++ % 6 === 0)) { const c = cv(), k = c.width / W, R0 = Math.max(1, px * k * 0.3), R1 = px * k * 0.5 + 3 * k, R2 = R1 + 4 * k, s = Math.ceil(R2) + 1;
      try { sg.clearRect(0, 0, 40, 40); sg.drawImage(c, bp[0] * k - s, bp[1] * k - s, 2 * s, 2 * s, 0, 0, 40, 40); const d = sg.getImageData(0, 0, 40, 40).data, q = 40 / (2 * s); let a = 0, na = 0, b = 0, nb = 0; const la = [0, 0, 0], lb = [0, 0, 0], lo = [0, 0, 0]; let no = 0; const O0 = px * k * 0.5 - 1.2 * k, O1 = px * k * 0.5 + 1.8 * k;
        for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) { const dd = Math.hypot(x - 20, y - 20) / q; if (!(dd <= R0 || (dd >= O0 && dd <= O1) || (dd >= R1 && dd <= R2))) continue; const i = (y * 40 + x) * 4, L = lum(d[i], d[i + 1], d[i + 2]); const Lb = lab(d[i], d[i + 1], d[i + 2]); if (dd >= O0 && dd <= O1) { no++; for (let j = 0; j < 3; j++) lo[j] += Lb[j]; } if (dd <= R0) { a += L; na++; for (let j = 0; j < 3; j++) la[j] += Lb[j]; } else if (dd >= R1 && dd <= R2) { b += L; nb++; for (let j = 0; j < 3; j++) lb[j] += Lb[j]; } }
        if (na && nb) { a /= na; b /= nb; const dB = Math.hypot(la[0] / na - lb[0] / nb, la[1] / na - lb[1] / nb, la[2] / na - lb[2] / nb), dO = no ? Math.hypot(lo[0] / no - lb[0] / nb, lo[1] / no - lb[1] / nb, lo[2] / no - lb[2] / nb) : 0;
          con = [(Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), Math.max(dB, dO)]; } } /* delta E: the ball or its outline ring against the ground, whichever stands out more */ catch (e) { con = null; } }
    const mvE = rec.lastEye ? Math.hypot(cam.eye[0] - rec.lastEye[0], cam.eye[1] - rec.lastEye[1], cam.eye[2] - rec.lastEye[2]) : 0, cut = mvE > Math.max(4, 0.15 * Math.hypot(cam.tgt[0] - cam.eye[0], cam.tgt[1] - cam.eye[1], cam.tgt[2] - cam.eye[2])); rec.lastEye = cam.eye.slice(); /* a cut: the eye jumps over 4 m and over 15 percent of its distance to the target in one frame (a fast pull-out to frame a six is not one) */
    const plan = window.__fieldDir && window.__fieldDir.plan, act = plan && plan.actor >= 0 && S.fielders[plan.actor];
    const chaser = act || (S.hit ? S.fielders.slice(1).reduce((m, f) => (!m || Math.hypot(f.x - B.x, f.y - B.y) < Math.hypot(m.x - B.x, m.y - B.y) ? f : m), null) : null);
    const tt = plan && plan.throwTo ? pr(plan.throwTo[0], plan.throwTo[1], 0.4) : null;
    if (rec.F.length < 150000) rec.F.push([now / 1000, n, S.phase, S.tick >= S.releaseTick ? 1 : 0, S.hit ? 1 : 0, cam.view || 'base', Math.atan2(cam.tgt[0] - cam.eye[0], cam.tgt[1] - cam.eye[1]) * 57.3, cut ? 1 : 0,
      bp ? (inF(bp) ? 1 : 0) : 0, +px.toFixed(2), hid ? 1 : 0, ui || 0, con == null ? null : +con[0].toFixed(2), chaser ? (inF(pr(chaser.x, chaser.y, 1)) ? 1 : 0) : null, tt ? (inF(tt) ? 1 : 0) : null, B.y > C.stumpsY + 0.3 ? 1 : 0, con == null ? null : +con[1].toFixed(1)]);
    // one frame per situation, 0.6 s after the contact
    if (window.__qaFrames && S.hit && tHit != null && now - tHit > 600 && !rec.shot) { rec.shot = true; const k = sit(S); if (!rec.shots[k]) { const c = cv(), w = 300, h = Math.round(w * H / W), o = document.createElement('canvas'); o.width = w; o.height = h;
      const g = o.getContext('2d'); for (const x of document.querySelectorAll('canvas')) if (x.width > 50) g.drawImage(x, 0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, w, 18); g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif'; g.fillText(k + '  ' + (cam.view || 'base'), 4, 13); rec.shots[k] = o.toDataURL('image/jpeg', 0.85); } }
    if (!S.hit) rec.shot = false;
    requestAnimationFrame(tick); };
  const sit = S => { const how = (S.result && S.result.how) || '', D = S.debug || {}, plan = window.__fieldDir && window.__fieldDir.plan;
    return /SIX/.test(how) ? 'six' : /FOUR/.test(how) ? 'four' : /RUN OUT/.test(how) ? 'run-out' : /CAUGHT/.test(how) ? (D.contact === 'EDGE' ? 'edge caught' : 'catch') : D.contact === 'EDGE' ? 'edge'
      : !S.hit ? (S.d && S.d.variation === 'short' ? 'short ball, no shot' : 'leave or miss') : plan && plan.throwTo ? 'throw' : S.d && S.d.variation === 'short' ? 'short ball' : 'other'; };
  const info = S => { const D = S.debug || {}, plan = window.__fieldDir && window.__fieldDir.plan; return { sit: sit(S), how: (S.result && S.result.how) || '', venue: G.venue, contact: D.contact || null, edgeThin: D.edgeThin ?? null, edgeSide: D.edgeSide || null, actor: plan && plan.actor != null ? plan.actor : null, near: plan && plan.edge ? (plan.edge.near || []).length : null }; };
  window.__qaInfo = () => G.S ? info(G.S) : null;
  requestAnimationFrame(tick); return true; })()`;

const srv = await serve(ROOT, { '/sixes/prototype/main.js': mainJs }), ch = await launch();
try {
  if (phone) { await ch.page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 3, mobile: true }); await ch.page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
  else await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo' + (venue ? '&venue=' + venue : ''));
  for (let i = 0; i < 300 && !(await ch.page.eval('!!(window.__G && window.__sceneReady && window.__sceneReady() && window.__CAM && window.__sixesEnv)')); i++) await new Promise(r => setTimeout(r, 300));
  if (framesDir) await ch.page.eval('window.__qaFrames = true');
  await ch.page.eval(REC);
  await new Promise(r => setTimeout(r, secs * 1000));
  const Q = await ch.page.eval('({ F: window.__qa.F, balls: window.__qa.balls, shots: window.__qa.shots })', 300000);
  // ---- the rules, per ball
  const by = new Map(); for (const r of Q.F) { if (!by.has(r[1])) by.set(r[1], []); by.get(r[1]).push(r); }
  const wrap = d => ((d + 540) % 360) - 180, fails = [], sits = {}, ballPx = [], hidden = [], under = [], contrast = [], deltaE = [];
  const list = [...by.entries()].filter(([k]) => Q.balls[k]);
  list.forEach(([k, L], li) => { const S = Q.balls[k], name = S.sit, row = sits[name] = sits[name] || { balls: 0, deliveryOut: 0, playOut: 0, chaserOut: 0, throwTargetOut: 0, worstTurn: 0, cutsMax: 0, notBaseAtRelease: 0 };
    row.balls++; const rel = L.findIndex(r => r[3] === 1), hit = L.findIndex(r => r[4] === 1);
    if (rel >= 0 && L[rel][5] !== 'base') { row.notBaseAtRelease++; fails.push(`ball ${k} (${name}): the ${L[rel][5]} view at the release`); }
    const del = L.slice(Math.max(0, rel), hit >= 0 ? hit : L.findIndex(r => r[15] === 1 || r[2] === 'done') >>> 0).filter(r => r[3] === 1); const dOut = del.filter(r => !r[8]).length;
    if (del.length && dOut / del.length > 0.1) { row.deliveryOut++; fails.push(`ball ${k} (${name}): the ball out of frame for ${Math.round(100 * dOut / del.length)} percent of the delivery`); }
    if (hit >= 0) { const t0 = L[hit][0], play = L.slice(hit).filter(r => r[2] !== 'done' && r[0] - t0 > 0.6);
      if (play.length > 5) { const bo = play.filter(r => !r[8]).length / play.length, co = play.filter(r => r[13] === 0).length / play.length;
        if (bo > 0.1) { row.playOut++; fails.push(`ball ${k} (${name}): the ball out of frame for ${Math.round(100 * bo)} percent of the play`); }
        if (co > 0.1) { row.chaserOut++; fails.push(`ball ${k} (${name}): its fielder out of frame for ${Math.round(100 * co)} percent of the play`); } }
      const tq = L.slice(hit).filter(r => r[14] != null); if (tq.length > 5 && tq.slice(-5).every(r => r[14] === 0)) { row.throwTargetOut++; fails.push(`ball ${k} (${name}): the stumps the throw goes to out of frame at its end`); }
      const nx = list[li + 1] ? list[li + 1][1] : [], span = L.slice(hit).concat(nx.slice(0, Math.max(0, nx.findIndex(r => r[3] === 1)) + 1)), cutSpan = L.slice(hit).concat(nx.slice(0, 3)); // cuts: to the next ball's cut back, not its over-start overview
      let worst = 0; for (let i = 0; i < span.length; i++) for (let j = i + 1; j < span.length && span[j][0] - span[i][0] <= 0.5; j++) worst = Math.max(worst, Math.abs(wrap(span[j][6] - span[i][6])));
      const cuts = cutSpan.filter(r => r[7]).length; row.worstTurn = Math.max(row.worstTurn, Math.round(worst)); row.cutsMax = Math.max(row.cutsMax, cuts);
      if (worst > 60) fails.push(`ball ${k} (${name}): the view turned ${Math.round(worst)} deg within 0.5 s`); if (cuts > 2) fails.push(`ball ${k} (${name}): ${cuts} cuts`); }
    for (const r of L) if (r[3] === 1 && r[2] !== 'done' && r[8]) { ballPx.push(r[9]); hidden.push(r[10]); under.push(r[11] ? 1 : 0); if (r[12] != null) contrast.push(r[12]); if (r[16] != null) deltaE.push(r[16]); } });
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; }, share = a => a.length ? +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(3) : null;
  if (ballPx.length && q(ballPx, 0) < 3) fails.push(`the ball was ${q(ballPx, 0)} px wide in play (floor 3)`);
  const edges = list.map(([k]) => ({ ball: k, ...Q.balls[k] })).filter(b => b.contact === 'EDGE');
  const res = { venue: venue || 'default', phone, seconds: secs, balls: list.length, edges, situations: sits, ball: { pxMin: q(ballPx, 0), pxP10: q(ballPx, 0.1), pxMed: q(ballPx, 0.5), hiddenShare: share(hidden), underUiShare: share(under), contrastP10: q(contrast, 0.1), contrastMed: q(contrast, 0.5), contrastMin: q(contrast, 0), deltaEP10: q(deltaE, 0.1), deltaEMed: q(deltaE, 0.5), deltaEMin: q(deltaE, 0) },
    fails: fails.slice(0, 30), failCount: fails.length, pageErrors: ch.page.errors.slice(0, 5) };
  if (framesDir) { fs.mkdirSync(framesDir, { recursive: true }); for (const [k, u] of Object.entries(Q.shots || {})) fs.writeFileSync(path.join(framesDir, `${phone ? 'phone' : 'desktop'}_${venue || 'default'}_${k.replace(/[^a-z]+/g, '-')}.jpg`), Buffer.from(u.split(',')[1], 'base64')); }
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  if (opt('rows')) fs.writeFileSync(opt('rows'), JSON.stringify({ F: Q.F, balls: Q.balls }));
  console.log(JSON.stringify(res, null, 1));
  if (argv.includes('--check')) { const bad = fails.length || res.pageErrors.length; console.log(bad ? `FAIL Sixes camera QA: ${fails.length} rule breaks` : 'PASS Sixes camera QA: every situation framed, no snap, the ball readable'); process.exitCode = bad ? 1 : 0; }
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
