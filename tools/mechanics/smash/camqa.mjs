// Smash camera and ball readability QA (Nelson's polish batch, item 7). A match the bot plays (?demo) in the game's own page (a throwaway
// headless Chrome), on one camera. Each frame, through the game's own projection (G.api.proj) and the ball mesh (SmashR3.ballMesh):
//   the ball in frame (3 percent margin) and each player (feet to 2.2 m, 0.5 m either side); the ball's size on screen (px); (a ball
//   behind a player is drawn by the renderer's x-ray, SmashR3.xrayOn, so it is not counted as hidden); under the UI (the top element at the ball's point is not the canvas); its
//   colour difference (CIE76 delta E: the ball or its outline ring against the ground round it, sampled from the 3D canvas)
//   the camera: the yaw of its aim and cuts (the eye jumping over 4 m and over 15 percent of its distance to the target in a frame); the change of ends' turn is counted on its own
// The situation of each frame: the serve (the toss and the serve's flight), a lob (the ball above 4 m), a smash (the last shot a smash),
// a drop shot, a wide ball (beyond the singles line, below 1.5 m), net play (a player within 5 m of the net), a rally, the change of ends.
// Rules (--check): in every situation the ball in frame at least 97 percent of its frames and each player at least 95 percent; the
// ball at least 3 px wide; no snap (a cut or a turn over 60 deg within 0.5 s) in play (between points and the change of ends excepted).
// node tools/mechanics/smash/camqa.mjs [--seconds 120] [--cam 0..4] [--phone] [--venue id] [--check] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const argv = process.argv.slice(2), ROOT = (i => (i >= 0 ? path.resolve(argv[i + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')))(argv.indexOf('--root')), /* --root: serve another checkout (the before, read only) */ opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const secs = +opt('seconds', 120), camI = +opt('cam', 0), phone = argv.includes('--phone'), jsonAt = opt('json', null), surface = opt('surface', null);

const REC = `(() => { const G = window.__smash, R3 = window.SmashR3, rec = window.__qa = [], orig = R3.render, K = G.K || { W: 4.115 }; let sample = 0, lastEye = null;
  const sc = document.createElement('canvas'); sc.width = sc.height = 40; const sg = sc.getContext('2d', { willReadFrequently: true });
  const lab = (r, g, b) => { const f = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }, R = f(r), G2 = f(g), B2 = f(b), X = (R * 0.4124 + G2 * 0.3576 + B2 * 0.1805) / 0.95047, Y = R * 0.2126 + G2 * 0.7152 + B2 * 0.0722, Z = (R * 0.0193 + G2 * 0.1192 + B2 * 0.9505) / 1.08883, h = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))]; };
  R3.render = st => { orig(st); const S = st.S; if (!S || rec.length > 60000) return; const W = innerWidth, H = innerHeight, m = 0.03;
    const pr = (x, y, z) => { const p = G.api.proj(x, y, z); return p ? [p[0], p[1], p[2]] : null; }, inF = (p, mm = m) => !!p && p[0] > W * mm && p[0] < W * (1 - mm) && p[1] > H * mm && p[1] < H * (1 - mm);
    const pl = w => { const P = S.pl[w], q = [pr(P.x - 0.5, P.y, 0), pr(P.x + 0.5, P.y, 0), pr(P.x, P.y, 2.2)], ok = q.every(p => inF(p));
      if (!ok && (window.__qaOut = window.__qaOut || []).length < 300) window.__qaOut.push([w, +P.x.toFixed(1), +P.y.toFixed(1), q.map(p => !p ? 'behind' : p[0] < W * m ? 'left' : p[0] > W * (1 - m) ? 'right' : p[1] < H * m ? 'top' : p[1] > H * (1 - m) ? 'bottom' : '').filter(Boolean).join(','), G.ends, !!G.endsAnim, S.phase]);
      return ok; };
    const B = S.ball, play = (S.phase === 'play' || S.phase === 'toss') && B, ls = S.lastShot || {};
    const k = G.endsAnim ? 'change of ends' : !play ? null : S.phase === 'toss' || S.serving ? 'serve' : B.z > 4 ? 'lob' : ls.kind === 'smash' ? 'smash' : ls.kind === 'drop' ? 'drop shot'
      : Math.abs(B.x) > K.W && B.z < 1.5 ? 'wide ball' : Math.abs(S.pl.H.y) < 5 || Math.abs(S.pl.O.y) < 5 ? 'net play' : 'rally';
    const c = st.cam, cut = lastEye && G.ends === rec.ends && Math.hypot(c.p[0] - lastEye[0], c.p[1] - lastEye[1], c.p[2] - lastEye[2]) > Math.max(4, 0.15 * Math.hypot(c.t[0] - c.p[0], c.t[1] - c.p[1], c.t[2] - c.p[2])); lastEye = c.p.slice(); rec.ends = G.ends; /* the ends flip moves the eye to the other end with the court: not a cut */
    let bp = null, px = 0, hid = 0, ui = 0, de = null; if (play) { bp = pr(B.x, B.y, Math.max(0.03, B.z)); const bm = R3.ballMesh;
      if (bp) { const f = (H / 2) / Math.tan(c.fov * Math.PI / 360); px = bm ? 2 * 0.052 * bm.scale.x * f / bp[2] : 0; } /* c.fov: the game's view fov (a tall screen's widened one) */
      if (bp && inF(bp, 0)) { const el = document.elementFromPoint(bp[0], bp[1]); if (el && el.tagName !== 'CANVAS' && getComputedStyle(el).pointerEvents !== 'none') ui = 1; }
      if (bp && inF(bp) && px >= 4 && sample++ % 6 === 0) { const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], kk = cv.width / W, s = Math.ceil(px * kk * 0.5 + 8 * kk) + 1;
        try { sg.clearRect(0, 0, 40, 40); sg.drawImage(cv, bp[0] * kk - s, bp[1] * kk - s, 2 * s, 2 * s, 0, 0, 40, 40); const d = sg.getImageData(0, 0, 40, 40).data, q = 40 / (2 * s), R0 = px * kk * 0.3, O0 = px * kk * 0.5 - 1.2 * kk, O1 = px * kk * 0.5 + 1.8 * kk, R1 = px * kk * 0.5 + 3 * kk, R2 = R1 + 4 * kk;
          const a = [0, 0, 0], o = [0, 0, 0], g = [0, 0, 0]; let na = 0, no = 0, ng = 0;
          for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) { const dd = Math.hypot(x - 20, y - 20) / q, inA = dd <= R0, inO = dd >= O0 && dd <= O1, inG = dd >= R1 && dd <= R2; if (!inA && !inO && !inG) continue; const i = (y * 40 + x) * 4, L = lab(d[i], d[i + 1], d[i + 2]);
            if (inA) { na++; for (let j = 0; j < 3; j++) a[j] += L[j]; } if (inO) { no++; for (let j = 0; j < 3; j++) o[j] += L[j]; } if (inG) { ng++; for (let j = 0; j < 3; j++) g[j] += L[j]; } }
          if (na && ng) { const dA = Math.hypot(...a.map((v, j) => v / na - g[j] / ng)), dO = no ? Math.hypot(...o.map((v, j) => v / no - g[j] / ng)) : 0; de = +Math.max(dA, dO).toFixed(1); } } catch (e) { de = null; } } }
    rec.push([performance.now() / 1000, k, bp ? (inF(bp) ? 1 : 0) : null, pl('H') ? 1 : 0, pl('O') ? 1 : 0, Math.atan2(c.t[0] - c.p[0], c.t[1] - c.p[1]) * 57.3 + 180 * (G.ends || 0), /* the yaw as drawn: after the change of ends the court is turned */ cut ? 1 : 0, +px.toFixed(2), hid, ui, de, G.cur && G.cur.surface]); };
  return true; })()`;

const srv = await serve(ROOT, {}), ch = await launch();
try {
  if (phone) { await ch.page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 3, mobile: true }); await ch.page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
  else await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/smash/index.html?demo');
  for (let i = 0; i < 300 && !(await ch.page.eval('!!(window.SmashR3 && window.SmashR3.ready && window.__smash && window.__smash.S)')); i++) await new Promise(r => setTimeout(r, 300));
  await ch.page.eval(`(() => { __smash.cam = ${camI}; __smash.api.startMatch(${surface ? `{ mode: 'match', opp: __smash.sel.opp, surface: '${surface}', format: __smash.sel.format }` : ''}); })()`); await ch.page.eval(REC);
  await new Promise(r => setTimeout(r, secs * 1000));
  const F = await ch.page.eval('window.__qa', 300000), by = {}, wrap = d => ((d + 540) % 360) - 180, px = [], des = [], fails = [];
  for (const r of F) { const k = r[1]; if (!k) continue; const s = by[k] = by[k] || { frames: 0, ballOut: 0, scoutOut: 0, oppOut: 0, small: 0, ui: 0 }; s.frames++; if (r[2] === 0) s.ballOut++; if (!r[3]) s.scoutOut++; if (!r[4]) s.oppOut++;
    if (r[2] === 1) { px.push(r[7]); if (r[7] < 3) s.small++; if (r[9]) s.ui++; if (r[10] != null) des.push(r[10]); } }
  let snaps = 0, worstTurn = 0, endsTurn = 0;
  for (let i = 0; i < F.length; i++) { if (F[i][6] && F[i][1] && F[i][1] !== 'change of ends') snaps++; /* a cut between points (the players reset to serve) is a television cut, not a snap */ for (let j = i + 1; j < F.length && F[j][0] - F[i][0] <= 0.5; j++) { const t = Math.abs(wrap(F[j][5] - F[i][5])); if (F[i][1] === 'change of ends' || F[j][1] === 'change of ends') endsTurn = Math.max(endsTurn, t); else worstTurn = Math.max(worstTurn, t); } }
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; }, sh = (n, d) => +(n / Math.max(1, d)).toFixed(3);
  const sit = Object.fromEntries(Object.entries(by).map(([k, s]) => [k, { frames: s.frames, ballOut: sh(s.ballOut, s.frames), scoutOut: sh(s.scoutOut, s.frames), oppOut: sh(s.oppOut, s.frames), ballUnder3px: sh(s.small, s.frames), underUi: sh(s.ui, s.frames) }]));
  for (const [k, s] of Object.entries(sit)) { if (k === 'change of ends') continue; if (s.ballOut > 0.03) fails.push(`${k}: the ball out of frame ${Math.round(100 * s.ballOut)} percent`); if (s.scoutOut > 0.05) fails.push(`${k}: Scout out of frame ${Math.round(100 * s.scoutOut)} percent`); if (s.oppOut > 0.05) fails.push(`${k}: the opponent out of frame ${Math.round(100 * s.oppOut)} percent`); }
  if (px.length && q(px, 0) < 3) fails.push(`the ball was ${q(px, 0)} px wide (floor 3)`); if (snaps) fails.push(`${snaps} cuts outside the change of ends`); if (worstTurn > 60) fails.push(`the view turned ${Math.round(worstTurn)} deg within 0.5 s`);
  const res = { cam: camI, phone, surface: surface || 'default', seconds: secs, situations: sit, ball: { pxMin: q(px, 0), pxP10: q(px, 0.1), pxMed: q(px, 0.5), deltaEMin: q(des, 0), deltaEP10: q(des, 0.1), deltaEMed: q(des, 0.5) }, worstTurnDeg: Math.round(worstTurn), changeOfEndsTurnDeg: Math.round(endsTurn), fails, pageErrors: ch.page.errors.slice(0, 3) };
  res.outOfFrame = await ch.page.eval('window.__qaOut || []');
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res, null, 1));
  if (argv.includes('--check')) { const bad = fails.length || res.pageErrors.length; console.log(bad ? `FAIL Smash camera QA (cam ${camI}${phone ? ', phone' : ''}): ${fails.length} rule breaks` : `PASS Smash camera QA (cam ${camI}${phone ? ', phone' : ''})`); process.exitCode = bad ? 1 : 0; }
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 50); }
