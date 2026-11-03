// Scout Sixes: the checks for Nelson's live-play points of 2026-10-23, in a throwaway headless Chrome (the game's own page and renderer).
//   card      (8) the per-ball card never cuts the shot's name, and stays on the screen, at phone and desktop size, normal and Larger text
//   mastery   (9) a filled mastery shows "mastered" with a Next button, never the practice count, and the next ball opens the next lesson
//   stumps    (6) back- and front-foot strokes: Scout's feet and the bat's blade never enter the stumps; his feet straddle the popping crease
//   skittle   (5) a bowled ball: a stump the ball does not meet stays upright; a met stump is torn out (fast) or knocked to a lean (slow); bails fly
//   stance    (1) the paws and the bat's handle stay outside the torso in the stance and through each stroke
// 2026-10-24 (his next list):
//   appeal    (1) leaves to spin and pace: never stumped off a leave; an appeal only for an LBW (or not out on the umpire's call)
//   menus     (live sixes-768169f) pressing a tab (the open one too) never drops the dark behind the menu, not even for a frame
//   throws    (live sixes-768169f) a shy at the stumps never stops dead there: past the stumps line the ball goes on (into the collector's
//             gloves, on as an overthrow, or off the stumps after a direct hit, which knocks the wicket at the striker's end)
//             The measure (Nelson 2026-10-31, the live throw): a shy passes when the drawn ball is taken in a keeper's or bowler's paw
//             (within 0.3 m of the paw, as freeze's "in a player's hand") at the stumps (within 1.6 m across and 2.2 m along of either
//             set), which includes a bowler's-end take just in front of the line. A ball not taken must still reach the stumps line
//             (within 0.3 m of the sim's stumps, or across the line through them square to the throw: a miss wide of them is legal
//             and runs on as an overthrow) and run on at least 0.5 m from there in the next 0.4 s. The live throw flies during the ball,
//             so the drawn ball is watched from the sim's first release to 5 s after the dead ball (2026-10-31).
//   edges     (2026-10-25) a nick: the 'edge' cue at contact; a close fielder it passes uncaught reacts (hands on head); the appeal only
//             when it is caught
//   freeze    (2026-10-26) after every kind of ball (leave, block, drive, run called) the drawn ball never sits still near either set of
//             stumps unless it is in a player's hand or gloves
//   umpire    (2026-10-26) caught or LBW: the bowler's-end umpire raises his finger (finger up 0.87 s / 1.07 s after the dead ball, when
//             the crowd plays, audio.js fingerAt); bowled: no signal
//   nonstriker   the non-striker starts each ball in his ground, backs up 0.5 to 2.0 m with the bowler (out at the release; Nelson
//             2026-10-30, "walked down the pitch with the bowler a bit"; RUNNING.md 2.10), is never more than 2.5 m out with no run
//             called, and is back behind his line at the end of every ball (2.5 s after the dead ball; when the next ball comes first, before
//             he backs up for it) (was, live sixes-768169f: out only when a run is likely)
//   fielding  (2, 3) a fielder with the ball in his hands looks up and away from it (the throw's target, or up the pitch); a ball with
//             no run on goes back to the gloves (no shy at the stumps); a shy only on the sim's run-out chance
// node tools/live_fixes_check.mjs [url] [--only name,name]   (url default http://127.0.0.1:8793/sixes/prototype/index.html?debug). Exit 1 on a failure.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2), url = args.find(a => !a.startsWith('--') && !/^[a-z,]+$/.test(a)) || 'http://127.0.0.1:8793/sixes/prototype/index.html?debug';
const oi = args.indexOf('--only'), only = oi >= 0 ? args[oi + 1].split(',') : null;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', sleep = ms => new Promise(r => setTimeout(r, ms));

const BOOT = `const w = ms => new Promise(r => setTimeout(r, ms)), G = window.__G, frame = () => new Promise(r => requestAnimationFrame(r));
  for (let i = 0; i < 800 && !(window.__scoutMenu && G && G.S && window.__rigs && window.__stumps && window.__ssCard); i++) await w(25);
  const M = window.__scoutMenu, out = { ok: true, notes: [] }, fail = m => { out.ok = false; out.notes.push(m); };`;

const CHECKS = {
  card: { devices: [['phone', 0], ['phone', 1], ['desktop', 0], ['desktop', 1]], js: big => `(async () => { ${BOOT}
    if (${big}) document.documentElement.setAttribute('data-mms-text', 'large');
    M.startGame({ mode: 'nets', venue: 'nets', attack: ['machine'], tier: 'beginner', helper: 'Coach' }); await w(1200); G.paused = true; await w(100);
    const K = window.__ssCard;
    for (const shot of ['Cover drive', 'Back-foot punch through the covers', 'Lofted cover drive over extra cover', 'Late cut past gully']) {
      K.show({ head: 'Correct', chip: { t: 'OK', c: 'ok' }, shot, dir: 40, kind: 'drive', lofted: false, acts: [] }); G.paused = false; await w(250); G.paused = true; await frame();
      const sn = K.el.querySelector('.sn'), r = K.el.getBoundingClientRect();
      if (!sn || sn.scrollWidth > sn.clientWidth + 1 || sn.scrollHeight > sn.clientHeight + 1) fail('cut: ' + shot);
      if (!(r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5)) fail('off the screen: ' + shot + ' at ' + [r.left, r.top, r.right, r.bottom].map(Math.round)); }
    return out; })()` },
  mastery: { devices: [['phone', 0]], js: () => `(async () => { ${BOOT}
    M.startGame({ mode: 'nets', venue: 'nets', attack: ['machine'], tier: 'beginner', helper: 'Coach' }); await w(800);
    const TU = window.__tutorial; TU.open(); TU._learn(3); await w(300); TU._stage('master'); await w(300);
    const cur = TU._cur(); cur.res = Array.from({ length: 10 }, () => ({ pass: true })); cur.n = 10; const i0 = cur.i;
    for (let k = 0; k < 4000 && !(G.S && G.S.phase === 'done' && TU._cur().n > 10); k++) await w(5); await w(400);
    const chip = (document.querySelector('#ss-tut .bar .pg') || {}).textContent || '';
    if (!/mastered/.test(chip) || /6\\/6/.test(chip)) fail('chip after mastery: ' + chip);
    if (!document.querySelector('#ss-tut .bar [data-act=next]')) fail('no Next button on the chip after mastery');
    window.__newBall && window.__newBall(); await w(800); const c2 = TU._cur();
    if (!(c2 && c2.i === i0 + 1 && c2.stage === 'learn')) fail('the next ball did not open the next lesson (' + (c2 && c2.i) + ' ' + (c2 && c2.stage) + ')');
    return out; })()` },
  stumps: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim; M.startGame({ mode: 'free', venue: 'english', attack: ['quick'], tier: 'advanced' }); await w(800);
    const R = window.__rigs.find(r => r.kind === 'scout'), C = window.__getC(), v = new (window.__r3scene.position.constructor)(), sy = C.stumpsY, hw = C.stumpHalfW + 0.04;
    const P = n => { R.bones[n].getWorldPosition(v); return { x: v.x, y: -v.y, z: v.z }; };
    const blade = () => { const o2 = []; if (!R.bat) return o2; R.bat.updateMatrixWorld(true); R.bat.traverse(o => { if (!o.isMesh) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox;
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { v.set(x, y, z).applyMatrix4(o.matrixWorld); o2.push({ x: v.x, y: -v.y, z: v.z }); } }); return o2; };
    const inStumps = p => Math.abs(p.x) < hw + 0.03 && p.y > sy - 0.06 && p.y < sy + 0.06 && p.z < 0.72;
    let feet = 0, bat = 0, balls = 0; const where = []; const crease = sy - (C.crease || 1.22), stance = [];
    for (const [hx, ax, ay] of [[-1, -0.3, -1], [-1, 0.9, -0.3], [-1, -0.9, -0.4], [1, 0.4, -0.9], [-1, 0.2, -1], [1, -0.5, -0.8], [-1, 0.5, -0.8], [1, 0.05, -1]]) {
      for (let i = 0; i < 2000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
      send({ type: 'hips', hx, hz: 0, open: 0 }); const S = G.S, pr = Sim.predict(S.C, G.seedNow, G.bwNow, hx >= 0 ? 'front' : 'back', hx, { ax, ay, speed: 0.85 });
      const tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(S.C, 0.85, S.bat.kit) * S.C.hz) : S.releaseTick + 100; let seenRel = false;
      const tB = performance.now(); while (G.S === S && S.phase !== 'done' && performance.now() - tB < 20000) { if (!S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax, ay, speed: 0.85 });
        if (!seenRel && S.tick >= S.releaseTick - 30) { seenRel = true; stance.push([P('footL').y, P('footR').y]); }
        for (const n of ['footL', 'footR', 'toeL', 'toeR']) if (inStumps(P(n))) feet++; for (const p of blade()) if (inStumps(p)) { bat++; if (where.length < 4) where.push(S.phase + ' ' + ((window.__batterDbg || {}).clip || '?') + '@' + (((window.__batterDbg || {}).time) ?? 0).toFixed(2) + ' ' + [p.x, p.y, p.z].map(x => x.toFixed(2))); break; } await frame(); }
      for (let i = 0; i < 90; i++) { for (const n of ['footL', 'footR', 'toeL', 'toeR']) if (inStumps(P(n))) feet++; for (const p of blade()) if (inStumps(p)) { bat++; if (where.length < 4) where.push('after ' + ((window.__batterDbg || {}).clip || '?') + '@' + (((window.__batterDbg || {}).time) ?? 0).toFixed(2) + ' push ' + (window.__batterDbg || {}).stumpPush + ' tick ' + G.S.tick + '/' + (window.__batterDbg || {}).tick + ' ' + [p.x, p.y, p.z].map(x => x.toFixed(2))); break; } await frame(); }
      balls++; window.__newBall && window.__newBall(); await w(300); }
    if (feet) fail(feet + ' frames with a foot in the stumps'); if (bat) fail(bat + ' frames with the bat in the stumps: ' + where.join(' | '));
    for (const [a, b] of stance) if (!(Math.min(a, b) < crease + 0.25 && Math.max(a, b) > crease - 0.35 && Math.max(a, b) < sy - 0.45)) fail('stance feet ' + a.toFixed(2) + ', ' + b.toFixed(2) + ' (crease ' + crease + ')');
    out.notes.push(balls + ' balls'); return out; })()` },
  skittle: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const runs = [];
    for (const bw of ['trundler', 'offspin', 'express']) { M.startGame({ mode: 'free', venue: 'english', attack: [bw], tier: 'advanced' }); await w(500);
      let S = null; const t0 = performance.now(); while (performance.now() - t0 < 90000) { S = G.S; if (!S) { await w(20); continue; } if (S.phase === 'done' && S.result) { if (/^BOWLED/.test(S.result.how) && S.result.impact) break; await w(150); window.__newBall && window.__newBall(); await w(150); } await w(20); }
      if (!S || !S.result || !/^BOWLED/.test(S.result.how)) { out.notes.push(bw + ': no bowled ball in 90 s'); continue; }
      const st = window.__stumps.bodies.filter(b => b.kind === 'stump'), bl = window.__stumps.bodies.filter(b => b.kind === 'bail'), up = new (window.__r3scene.position.constructor)();
      const t1 = performance.now(); while (performance.now() - t1 < 3200) await frame();
      const sh = window.__stumps.fx.shares, sp = Math.hypot(S.result.impact.vx, S.result.impact.vy, S.result.impact.vz);
      st.forEach((b, i) => { up.copy(b.axis).applyQuaternion(b.q); const tilt = Math.acos(Math.max(-1, Math.min(1, up.dot(b.axis)))) * 57.3, d = Math.hypot(b.p.x - b.rest.p.x, b.p.y - b.rest.p.y);
        if (sh[i] < 0.05 && (tilt > 2 || d > 0.02)) fail(bw + ': stump ' + i + ' was not met and moved (tilt ' + tilt.toFixed(0) + ', ' + d.toFixed(2) + ' m)');
        if (sh[i] >= 0.05 && sp * sh[i] > 22 && d < 1) fail(bw + ': stump ' + i + ' met at ' + (sp * sh[i]).toFixed(1) + ' m/s stayed within 1 m');
        if (sh[i] >= 0.05 && sp * sh[i] <= 22 && !(tilt >= 6 && tilt <= 45 && d < 0.4)) fail(bw + ': stump ' + i + ' met at ' + (sp * sh[i]).toFixed(1) + ' m/s: lean ' + tilt.toFixed(0) + ', moved ' + d.toFixed(2) + ' m'); });
      for (const b of bl) if (Math.hypot(b.p.x - b.rest.p.x, b.p.y - b.rest.p.y) < 0.5) fail(bw + ': a bail stayed on');
      runs.push(bw + ' ' + sp.toFixed(0) + ' m/s shares ' + sh.map(x => x.toFixed(2)).join('/')); }
    out.notes.push(...runs); return out; })()` },
  appeal: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const tally = {};
    for (const bw of ['offspin', 'legspin', 'quick']) { M.startGame({ mode: 'free', venue: 'english', attack: [bw], tier: 'advanced', helper: 'Hints' }); await w(600);
      for (let n = 0; n < 12; n++) { const S = G.S; for (let i = 0; i < 3000 && !(S.phase === 'runup' && S.tick > 5); i++) await w(5);
        if (n % 2) window.__sixesSend({ type: 'hips', hx: 1, hz: 0, open: 0 }); // every other leave after a press forward
        for (let i = 0; i < 3000 && S.phase !== 'flight'; i++) await w(5); window.__sixesSend({ type: 'leave' }); window.__says = [];
        for (let i = 0; i < 3000 && S.phase !== 'done'; i++) await w(5); await w(1500);
        const how = S.result.how, ap = (window.__says || []).filter(x => /appeal/.test(x.clips));
        if (how === 'STUMPED') fail(bw + ': stumped off a leave');
        if (ap.length && !/^(LBW|NOT OUT)/.test(how)) fail(bw + ': an appeal on a leave that ended ' + how);
        const k = how.split(' (')[0] + (ap.length ? ' +appeal' : ''); tally[k] = (tally[k] || 0) + 1;
        window.__newBall && window.__newBall(); await w(300); } }
    out.notes.push(JSON.stringify(tally)); return out; })()` },
  menus: { devices: [['phone', 0], ['desktop', 0]], js: () => `(async () => { ${BOOT}
    const tab = id => document.querySelector('.mms-tabbar [data-tab="' + id + '"]'); let frames = 0, bad = 0; const where = [];
    for (let i = 0; i < 400 && !tab('title'); i++) await w(25); if (!tab('title')) { fail('no tab bar'); return out; }
    const watch = async label => { const t0 = performance.now(); while (performance.now() - t0 < 450) { await frame(); frames++;
      const el = document.querySelector('#ss-ui .ss-screen.on'), cs = el && getComputedStyle(el), op = cs ? +cs.opacity : 0, bg = cs ? cs.backgroundImage + cs.backgroundColor : '';
      if (!el || op < 0.999 || !(bg.includes('gradient') || bg.includes('rgba(10, 8, 5'))) { bad++; if (where.length < 4) where.push(label + ' at ' + Math.round(performance.now() - t0) + ' ms: ' + (el ? 'opacity ' + op.toFixed(2) : 'no screen')); } } };
    for (const id of ['title', 'title', 'practice', 'practice', 'leaderboard', 'leaderboard', 'you', 'you', 'title']) { tab(id).click(); await watch(id); }
    const back = document.querySelector('#ss-ui [data-act="back"], #ss-ui .mms-appbar__back'); if (back) { tab('practice').click(); await w(300); const b = document.querySelector('#ss-ui [data-act="back"], #ss-ui .mms-appbar__back'); if (b) { b.click(); await watch('back'); } }
    if (bad) fail(bad + '/' + frames + ' frames without the dark behind the menu: ' + where.join(' | '));
    out.notes.push(frames + ' frames'); return out; })()` },
  throws: { devices: [['desktop', 0], ['phone', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim, FD = window.__fieldDir, BM = window.__ballMesh, ST = window.__stumps; let shies = 0, hits = 0; const seen = [], hows = {};
    M.startGame({ mode: 'free', venue: 'english', attack: ['trundler'], tier: 'advanced', helper: 'Hints' }); await w(800);
    const gaps = [[0.8, -0.55], [-0.8, -0.5], [0.55, -0.85], [-0.5, -0.85], [0.4, -0.9]];
    for (let b = 0; b < 36 && (shies < 5 || !hits); b++) { const [ax, ay] = gaps[b % gaps.length]; for (let i = 0; i < 4000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
      const S = G.S; send({ type: 'hips', hx: 1, hz: 0, open: 0 }); const pr = Sim.predict(S.C, G.seedNow, G.bwNow, 'front', 1, { ax, ay, speed: 0.6 });
      const tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(S.C, 0.6, S.bat.kit) * S.C.hz) : S.releaseTick + 100; let called = false;
      const fr = [], hv = new (window.__r3scene.position.constructor)(), BWR = window.__bowlerDir && window.__bowlerDir.f && window.__bowlerDir.f.rig; let relT = null, A1 = null; /* the bowler's rig is built as a 'fielder'; A1: the sim's stumps the first shy goes at (after a miss the plan re-plans the next throw) */
      const paws = () => { const out = []; for (const R of window.__rigs || []) { const k = R === BWR ? 'bowler' : R.kind; if (k === 'keeper' || k === 'bowler') for (const n of ['handR', 'handL']) { const b = R.bones && R.bones[n]; if (b) { b.getWorldPosition(hv); out.push([hv.x, -hv.y, hv.z, k]); } } } return out; };
      const snap = () => { const bx = BM.position.x, by = -BM.position.y, bz = BM.position.z; let tk = null; if (Math.abs(bx) < 1.6 && Math.abs(Math.abs(by) - S.C.stumpsY) < 2.2) { const h = paws().find(q => Math.hypot(q[0] - bx, q[1] - by, q[2] - bz) < 0.3); if (h) tk = h[3]; } fr.push([performance.now(), bx, by, tk]); }; // in a keeper's or bowler's paw at the stumps
      const tB = performance.now(); while (G.S === S && S.phase !== 'done' && performance.now() - tB < 20000) { if (!S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax, ay, speed: 0.6 }); if (S.hit && !called) { called = true; send({ type: 'run', call: 'go' }); } await frame(); if (relT === null && S.field && S.field.throws > 0) { relT = fr.length; A1 = [0.1, S.field.end === 0 ? S.C.stumpsY : -S.C.stumpsY]; } if (relT !== null) snap(); }
      { const k = S.result.how.split(' (')[0] + (FD.plan && FD.plan.shy ? ' shy' : ''); hows[k] = (hows[k] || 0) + 1; }
      const P = FD.plan; if (P && P.shy && P.throwTo && !(P.actor === 0 && P.throwTo[1] > 0)) { shies++; /* the keeper at his own end breaks the wicket with the ball in his gloves: no throw */ const A = A1 || [P.throwTo[0], P.throwTo[1]], t0 = performance.now(); let tA = null, after = null, bail = 0;
        const bails = ST.bodies.filter(x => x.kind === 'bail'); let taken = null;
        // the live throw is in flight during the ball: the drawn ball from the sim's release (fr), then 5 s more after the dead ball
        while (performance.now() - t0 < 5000) { snap(); for (const q of bails) bail = Math.max(bail, Math.hypot(q.p.x - q.rest.p.x, q.p.y - q.rest.p.y, q.p.z - q.rest.p.z)); await frame(); }
        // the stumps line: across the throw's line through the stumps. A shy reaches it at the stumps (a hit, or a take over the bails) or
        // wide of them (a miss: legal cricket, the overthrow runs on), and goes on past it; it never stops dead there (2026-10-31)
        const f0 = fr[0] || [0, A[0], A[1]], l0 = Math.hypot(A[0] - f0[1], A[1] - f0[2]) || 1, ux = (A[0] - f0[1]) / l0, uy = (A[1] - f0[2]) / l0, al = (x, y) => (x - A[0]) * ux + (y - A[1]) * uy;
        let px = null, py = null, dMin = 1e9, X = null, wide = 0; // the ball's path between two frames (a slow phone frame can carry it a metre or two past the line)
        for (const [tm, bx, by, tk] of fr) { if (tk && !taken) taken = tk;
          if (tA === null) { const sx = px === null ? bx : px, sy = py === null ? by : py, dx = bx - sx, dy = by - sy, L2 = dx * dx + dy * dy, u = L2 > 1e-9 ? Math.max(0, Math.min(1, ((A[0] - sx) * dx + (A[1] - sy) * dy) / L2)) : 0;
            const dd = Math.hypot(sx + dx * u - A[0], sy + dy * u - A[1]); dMin = Math.min(dMin, dd);
            if (dd < 0.3) { tA = tm; X = [sx + dx * u, sy + dy * u]; } else if (al(bx, by) >= 0) { const a0 = al(sx, sy), a1 = al(bx, by), k = a1 > a0 ? Math.max(0, -a0) / (a1 - a0) : 1; tA = tm; X = [sx + dx * k, sy + dy * k]; wide = Math.hypot(X[0] - A[0], X[1] - A[1]); } }
          px = bx; py = by; if (tA !== null && after === null && tm - tA > 400) after = Math.hypot(bx - X[0], by - X[1]); }
        if (tA !== null && after === null) { const q = fr[fr.length - 1]; after = Math.hypot(q[1] - X[0], q[2] - X[1]); } // reached the line on the last frames
        const how = S.result.how.split(' (')[0]; seen.push(how + (P.hit ? ' hit' : '') + ' ' + (taken ? 'taken by the ' + taken : after === null ? 'never at the stumps' : (wide ? 'wide ' + wide.toFixed(1) + ' m, ' : '') + after.toFixed(1) + ' m on'));
        if (taken) { /* taken in a keeper's or bowler's paw at the stumps: the rule holds */ } else if (tA === null) fail('shy ' + shies + ' (' + how + '): the ball never reached the stumps line (closest ' + dMin.toFixed(2) + ' m to ' + A.map(v => v.toFixed(1)) + ', ended at ' + [BM.position.x, -BM.position.y].map(v => v.toFixed(1)) + ')'); else if (after < 0.5) fail('shy ' + shies + ' (' + how + '): the ball stopped at the stumps (' + after.toFixed(2) + ' m on after 0.4 s)');
        if (P.hit && A[1] > 0) { hits++; if (bail < 0.3) fail('a direct hit at the striker end left the bails on'); } }
      window.__newBall && window.__newBall(); await w(300); }
    if (shies < 3) fail('only ' + shies + ' shies (' + JSON.stringify(hows) + ')'); out.notes.push(seen.join(', ') + ' ' + JSON.stringify(hows)); return out; })()` },
  edges: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim, FD = window.__fieldDir; let nicks = 0, past = 0, reacted = 0, cues = 0; const seen = {};
    M.startGame({ mode: 'free', venue: 'english', attack: ['quick'], tier: 'advanced', helper: 'Off' }); await w(800);
    for (let b = 0; b < 40 && nicks < 6; b++) { G.wkts = 0; /* the check plays on: no innings end */ for (let i = 0; i < 4000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
      const S = G.S, C = S.C, pr = Sim.predict(C, G.seedNow, G.bwNow, 'front', 1, { ax: 0, ay: -1, speed: 0.85 }); if (!pr || !pr.cross) { window.__newBall && window.__newBall(); await w(300); continue; }
      const gram = Sim.grammar(C, 1, 0, 0, -1, 0.85, 0, 0), BP = Sim.batPlane(C, 1, 0, -1, gram), FF = Sim.footFit(C, { shift: 0, open: 0 }, { ax: 0, ay: -1, open: 0, hz: 0 }, gram, { level: 0 }, BP.horiz);
      send({ type: 'hips', hx: 1, hz: 0, open: 0 }); const ct = Sim.crossTick(C, G.seedNow, G.bwNow, 'front', 1); send({ type: 'guard', v: (ct ? ct.ball.x : 0) - FF.line - (0.12 + 0.03 * (b % 3)) }); // the bat a little inside the line: the outside edge
      const tSw = Math.round(pr.cross.tick - Sim.swingDur(C, 0.85, S.bat.kit) * C.hz); window.__says = [];
      const got = new Set(); // reactions from the hit on: a nick past the slips early, fielded seconds later, has finished its reaction by the dead ball
      const tB = performance.now(); while (G.S === S && S.phase !== 'done' && performance.now() - tB < 20000) { if (!S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax: 0, ay: -1, speed: 0.85 });
        const P0 = FD.plan; if (P0 && P0.edge) for (const q of P0.edge.near) { const f = FD.team[q.i]; if (f && f.pose && f.pose._kind === 'groan') got.add(q.i); } await frame(); }
      (window.__edgeLog = window.__edgeLog || []).push(b + ':' + (S.debug.contact || '-') + ':' + ((S.result || {}).how || '').split(' (')[0] + ':' + (G.S === S ? 'same' : 'new'));
      if (S.debug.contact !== 'EDGE' || G.S !== S) { window.__newBall && window.__newBall(); await w(300); continue; } nicks++; // G.S !== S: the innings ended on that ball (a new one started)
      const P = FD.plan, near = (P && P.edge && P.edge.near) || [], t0 = performance.now(); let cue = false;
      while (performance.now() - t0 < 3000 && G.S === S) { const ev = window.__FIELD_EVENTS || []; if (ev.some(e => e.type === 'edge' && e.done)) cue = true;
        for (const q of near) { const f = FD.team[q.i]; if (f && f.pose && f.pose._kind === 'groan') got.add(q.i); } await frame(); }
      if (cue) cues++; else fail('ball ' + b + ': no edge cue (' + S.result.how + '; events ' + [...new Set((window.__FIELD_EVENTS || []).map(e => e.type + (e.done ? '+' : '')))].join(' ') + '; plan ' + !!P + ' edge ' + !!(P && P.edge) + ')');
      past += near.length; reacted += got.size; for (const q of near) if (!got.has(q.i)) fail('ball ' + b + ': ' + FD.team[q.i].name + ' did not react to the nick past him');
      const ap = (window.__says || []).some(x => /appeal/.test(x.clips)), caught = /^CAUGHT/.test(S.result.how);
      if (ap && !caught && !/^(LBW|NOT OUT|STUMPED)/.test(S.result.how)) fail('ball ' + b + ': an appeal for a nick that was not caught (' + S.result.how + ')');
      const k = S.result.how.split(' (')[0] + ' t' + (Math.round((S.debug.edgeThin || 0) * 10) / 10); seen[k] = (seen[k] || 0) + 1;
      window.__newBall && window.__newBall(); await w(300); }
    if (nicks < 3) fail('only ' + nicks + ' nicks: ' + (window.__edgeLog || []).join(' ')); out.notes.push(nicks + ' nicks, ' + cues + ' cues, ' + reacted + '/' + past + ' close fielders reacted; ' + JSON.stringify(seen)); return out; })()` },
  freeze: { devices: [['desktop', 0], ['phone', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim, FD = window.__fieldDir, BM = window.__ballMesh, v = new (window.__r3scene.position.constructor)(); let balls = 0; const tally = {}, bad = [];
    const hands = () => { const out = []; for (const R of window.__rigs || []) for (const n of ['handR', 'handL', 'hand_R_prop']) { const b = R.bones && R.bones[n]; if (b) { b.getWorldPosition(v); out.push([v.x, -v.y, v.z]); } } return out; };
    const plays = ['leave', 'block', 'drive', 'driveRun', 'drive', 'block', 'driveRun', 'leave', 'cutRun', 'drive', 'driveRun', 'block'];
    for (const bw of ['trundler', 'quick', 'offspin', 'express']) { M.startGame({ mode: 'free', venue: 'english', attack: [bw], tier: 'advanced', helper: 'Hints' }); await w(800);
      for (let k = 0; k < plays.length; k++) { G.wkts = 0; const kind = plays[k]; for (let i = 0; i < 4000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
        const S = G.S, C = S.C, ax = /cut/.test(kind) ? 0.95 : 0.45, ay = /cut/.test(kind) ? -0.3 : -0.85, sp = kind === 'block' ? 0.25 : 0.7, foot = /cut/.test(kind) ? -1 : 1;
        send({ type: 'hips', hx: foot, hz: 0, open: 0 }); const pr = Sim.predict(C, G.seedNow, G.bwNow, foot >= 0 ? 'front' : 'back', foot, { ax, ay, speed: sp }), tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(C, sp, S.bat.kit) * C.hz) : S.releaseTick + 100; let called = false;
        const tB = performance.now(); while (G.S === S && S.phase !== 'done' && performance.now() - tB < 20000) { if (kind === 'leave' && S.phase === 'flight' && !S.bat.leave) send({ type: 'leave' }); if (kind !== 'leave' && !S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax, ay, speed: sp }); if (/Run/.test(kind) && S.hit && !called) { called = true; send({ type: 'run', call: 'go' }); } await frame(); }
        if (G.S !== S) continue; balls++; const P = FD.plan, how = S.result.how.split(' (')[0], key = kind + ':' + how + (P && P.shy ? ':shy' : P && P.throwTo ? ':return' : ''); tally[key] = (tally[key] || 0) + 1;
        let still = 0, last = null, flagged = false; const t0 = performance.now();
        while (performance.now() - t0 < 6000 && G.S === S) { const p = [BM.position.x, -BM.position.y, BM.position.z]; const moved = last ? Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) : 1; last = p;
          const atStumps = Math.abs(p[0]) < 1.6 && Math.abs(Math.abs(p[1]) - C.stumpsY) < 2.2, inHand = hands().some(h => Math.hypot(h[0] - p[0], h[1] - p[1], h[2] - p[2]) < 0.3);
          still = moved < 0.01 && atStumps && !inHand && BM.visible ? still + 1 : 0;
          if (still > 24 && !flagged) { flagged = true; bad.push(key + ' at ' + p.map(x => x.toFixed(2)) + ' (' + Math.round(performance.now() - t0) + ' ms after the ball)'); }
          await frame(); }
        window.__newBall && window.__newBall(); await w(300); } }
    for (const b of bad) fail('frozen at the stumps: ' + b); out.notes.push(balls + ' balls ' + JSON.stringify(tally)); return out; })()` },
  umpire: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim, U = window.__castDir.umpBowl, v = new (window.__r3scene.position.constructor)(); const seen = []; let outs = 0, bowled = 0, k = 0;
    const handZ = () => { const b = U.rig && U.rig.bones && (U.rig.bones.handR || U.rig.bones.hand_R); if (!b) return 0; b.getWorldPosition(v); return v.z; };
    M.startGame({ mode: 'free', venue: 'english', attack: ['quick'], tier: 'advanced', helper: 'Off' }); await w(800);
    for (let b = 0; b < 60 && (outs < 3 || !bowled); b++) { G.wkts = 0; for (let i = 0; i < 4000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
      const S = G.S, C = S.C, edge = b % 2 === 0, ct = Sim.crossTick(C, G.seedNow, G.bwNow, 'front', 1), gram = Sim.grammar(C, 1, 0, 0, -1, 0.85, 0, 0), BP = Sim.batPlane(C, 1, 0, -1, gram), FF = Sim.footFit(C, { shift: 0, open: 0 }, { ax: 0, ay: -1, open: 0, hz: 0 }, gram, { level: 0 }, BP.horiz);
      send({ type: 'hips', hx: 1, hz: 0, open: 0 }); if (edge && ct) send({ type: 'guard', v: ct.ball.x - FF.line - 0.13 });
      const pr = Sim.predict(C, G.seedNow, G.bwNow, 'front', 1, { ax: 0, ay: -1, speed: 0.85 }), tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(C, 0.85, S.bat.kit) * C.hz) : -1;
      const tB = performance.now(); while (G.S === S && S.phase !== 'done' && performance.now() - tB < 20000) { if (!edge && S.phase === 'flight' && !S.bat.leave) send({ type: 'leave' }); if (edge && !S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax: 0, ay: -1, speed: 0.85 }); await frame(); }
      const how = (S.result.how || '').split(' (')[0]; if (G.S !== S || !/^(CAUGHT|LBW|BOWLED)/.test(how)) { window.__newBall && window.__newBall(); await w(300); continue; }
      const z0 = handZ(), t0 = performance.now(); let up = null, sig = 'none';
      while (performance.now() - t0 < 4500 && G.S === S) { const t = performance.now() - t0;
        if (U.group.userData.signal !== 'none') sig = U.group.userData.signal; if (up === null && handZ() > z0 + 0.35) up = t; await frame(); }
      if (/^BOWLED/.test(how)) { bowled++; if (sig !== 'none' || up !== null) fail('bowled: the umpire signalled (' + sig + ')'); seen.push('bowled none'); }
      else { outs++; const want = /^CAUGHT/.test(how) ? 870 : 1070; if (up === null) fail(how + ': the umpire did not raise his finger'); else if (Math.abs(up - want) > 350) fail(how + ': the finger came at ' + Math.round(up) + ' ms, the crowd at ' + want);
        seen.push(how + ' finger up ' + (up === null ? 'never' : Math.round(up) + ' ms')); }
      window.__newBall && window.__newBall(); await w(300); }
    if (outs < 2) fail('only ' + outs + ' caught or LBW'); out.notes.push(seen.join(', ')); return out; })()` },
  nonstriker: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim; M.startGame({ mode: 'free', venue: 'english', attack: ['trundler'], tier: 'advanced', helper: 'Hints' }); await w(800);
    const C = window.__getC(), cy = -C.stumpsY + (C.crease || 1.22), ns = window.__castDir.ns, v = new (window.__r3scene.position.constructor)(), recs = []; let pending = null; // pending: his start, measured before the next ball's back-up when the game started that ball itself
    const feet = () => { const b = ns.rig.bones; ns.rig.holder.updateMatrixWorld(true); return Math.max(-b.footL.getWorldPosition(v).y, -b.footR.getWorldPosition(v).y) - cy; }; // metres past his popping crease (+ = out of his ground)
    for (const kind of ['leave', 'block', 'drive', 'leave', 'drive', 'block', 'drive', 'block', 'leave', 'drive']) { for (let i = 0; i < 3000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
      const S = G.S, sp = kind === 'block' ? 0.3 : 0.7; send({ type: 'hips', hx: 1, hz: 0, open: 0 }); let max = -9, far = 0; const start = pending != null ? pending : feet(); pending = null;
      const pr = Sim.predict(S.C, G.seedNow, G.bwNow, 'front', 1, { ax: 0.4, ay: -0.9, speed: sp }), tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(S.C, sp, S.bat.kit) * S.C.hz) : S.releaseTick + 100;
      let rel = null; const tB = performance.now(); while (G.S === S && S.phase !== 'done' && performance.now() - tB < 20000) { if (kind === 'leave' && S.phase === 'flight' && !S.bat.leave) send({ type: 'leave' }); if (kind !== 'leave' && !S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax: 0.4, ay: -0.9, speed: sp });
        far = Math.max(far, S.hit ? Math.hypot(S.ball.x, S.ball.y - C.stumpsY) : 0); max = Math.max(max, feet()); if (rel == null && S.tick >= S.releaseTick) rel = feet(); await frame(); }
      // after the dead ball: 2.5 s for his walk back. When the game starts the next ball itself in that time (the end of an innings), he
      // must be back in his ground before the sim backs him up for that ball (its release less backUp.startS)
      let next = null; const t0 = performance.now(); while (performance.now() - t0 < 6000) { const N = G.S; if (N !== S && !next) next = { S: N, min: 9 };
        if (!next) { if (performance.now() - t0 >= 2500) break; max = Math.max(max, feet()); } else { if (N !== next.S || N.tick > N.releaseTick - (C.running.backUp.startS ?? 1) * C.hz) break; next.min = Math.min(next.min, feet()); } await frame(); }
      const end = next ? next.min : feet(); if (next) pending = next.min;
      if (start > 0) fail('ball ' + recs.length + ': he starts ' + start.toFixed(2) + ' m out of his ground');
      if (end > 0) fail('ball ' + recs.length + ' (' + S.result.how + '): ' + end.toFixed(2) + ' m out of his ground at the end' + (next ? ' (the next ball came first: not back before he backs up again)' : ''));
      if (rel == null) { out.notes.push('ball ' + recs.length + ': no frame between the release and the end (skipped)'); } else if (rel < 0.5 || rel > 2.0) fail('ball ' + recs.length + ': ' + rel.toFixed(2) + ' m out at the release (he backs up 0.5 to 2.0 m with the bowler)');
      if (max > 2.5) fail('ball ' + recs.length + ' (' + kind + ', ' + S.result.how + '): ' + max.toFixed(2) + ' m out with no run called (at most 2.5)');
      recs.push(kind + ' ' + (rel == null ? '-' : rel.toFixed(1)) + '/' + max.toFixed(1)); window.__newBall && window.__newBall(); await w(400); }
    out.notes.push('furthest out per ball: ' + recs.join(', ')); return out; })()` },
  transitions: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim, FD = window.__fieldDir, WAIT = +(window.__TR_WAIT ?? 0.6); const balls = [];
    M.startGame({ mode: 'free', venue: 'english', attack: ['trundler', 'offspin'], tier: 'advanced', helper: 'Hints' }); await w(800);
    const gaps = [[0.55, -0.85], [-0.5, -0.85], [0.8, -0.55], [-0.8, -0.5], [0.4, -0.9], [0.25, -0.95], [0.1, -1], [-0.7, -0.6]];
    for (let b = 0; b < +(window.__TR_N ?? 10); b++) { const [ax, ay] = gaps[b % gaps.length], run = b % 2 === 0, S = G.S, rec = [], marks = S.fielders.map(f => [f.x0 ?? f.x, f.y0 ?? f.y]);
      let swung = false, called = false, tDone = null, tSw = null; const t0 = performance.now(); { const pr = window.__preRoll; S.__hold = pr && pr.S === S ? pr.hold : null; }
      while (performance.now() - t0 < 30000) { const now = performance.now(); if (G.paused && M.state.screen === 'pause') { M.resume(); await frame(); continue; } /* the headless page's own visibility pause */
        if (S.phase === 'runup' && tSw === null && S.tick > 2) { send({ type: 'hips', hx: 1, hz: 0, open: 0 }); const pr = Sim.predict(S.C, G.seedNow, G.bwNow, 'front', 1, { ax, ay, speed: 0.75 }); tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(S.C, 0.75, S.bat.kit) * S.C.hz) : S.releaseTick + 100; }
        if (tSw !== null && !swung && S.tick >= tSw - 3) { swung = true; send({ type: 'swing', ax, ay, speed: 0.75 }); }
        if (run && S.hit && !called) { called = true; send({ type: 'run', call: 'go' }); }
        if (S.phase === 'done' && tDone === null) tDone = now;
        const E = window.__CAM && window.__CAM.eye;
        rec.push([Math.round(now - t0), S.phase + (M.state.screen !== 'play' ? ':' + M.state.screen : ''), S.tick, window.__cutS === S ? 1 : 0, E ? E.map(v => +v.toFixed(2)) : null, FD.team.map(f => [+f.group.position.x.toFixed(2), +(-f.group.position.y).toFixed(2), f.group.visible ? 1 : 0, (f.act ? f.act.kind : '') + '/' + (f.pose ? f.pose._kind : ''), +((f.pose && f.pose._speed != null ? f.pose._speed : f.speed) || 0).toFixed(2)]), S.fielders.map(f => [+f.x.toFixed(2), +f.y.toFixed(2)])]);
        if (tDone !== null && now - tDone > WAIT * 1000) break; await frame(); }
      balls.push({ hold: S.__hold, pz: [!!G.paused, !!(M.isBlocking && M.isBlocking()), G.S === S, S.bat && !!S.bat.swing, tSw, swung].join('/'), b, ball: G.ball, how: S.result && S.result.how, rel: S.releaseTick, marks, names: S.fielders.map(f => f.n), rec }); window.__newBall && window.__newBall(); await frame(); }
    // a jump: a drawn fielder 1 m or more in one frame; fast: over 7 m/s across 0.15 s; at the release: off his mark by more than 1 m
    const jumps = [], fast = {}, off = []; for (const B of balls) { const R = B.rec, nF = B.names.length;
      for (let k = 1; k < R.length; k++) for (let i = 0; i < nF; i++) { const a = R[k - 1][5][i], c = R[k][5][i]; if (!a || !c || !c[2] || !a[2]) continue; const d = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (d >= 1) jumps.push('ball ' + B.b + ' ' + B.names[i] + ' ' + d.toFixed(1) + ' m (' + R[k][1] + (R[k][3] ? ' cut' : '') + ' t ' + R[k][0] + ')'); }
      for (let k = 0; k < R.length; k++) { let j = k; while (j < R.length - 1 && R[j][0] - R[k][0] < 150) j++; const dt = (R[j][0] - R[k][0]) / 1000; if (dt < 0.1) continue;
        for (let i = 0; i < nF; i++) { const a = R[k][5][i], c = R[j][5][i]; if (!c[2] || !a[2]) continue; const v = Math.hypot(c[0] - a[0], c[1] - a[1]) / dt; if (v > 7) { const key = B.b + ' ' + B.names[i] + ' ' + R[k][1]; fast[key] = Math.max(fast[key] || 0, +v.toFixed(1)); } } }
      const kr = R.findIndex(r => r[2] >= B.rel); if (kr >= 0) R[kr][5].forEach((c, i) => { if (!c[2]) return; const d = Math.hypot(c[0] - B.marks[i][0], c[1] - B.marks[i][1]); if (d > 1) off.push('ball ' + B.b + ' ' + B.names[i] + ' ' + d.toFixed(1) + ' m'); }); }
    out.notes.push('jumps ' + jumps.length + ': ' + jumps.slice(0, 40).join(', '));
    out.notes.push('fast ' + Object.keys(fast).length + ': ' + Object.entries(fast).slice(0, 40).map(([k, v]) => k + ' ' + v).join(', '));
    // between balls (the run-up and its hold): a fielder never above the stride's pace (3.5 m/s across 0.15 s, Nelson 2026-11-01)
    const hurry = {}; for (const B of balls) { const R = B.rec; for (let k = 0; k < R.length; k++) { if (!/^runup/.test(R[k][1])) continue; let j = k; while (j < R.length - 1 && R[j][0] - R[k][0] < 150) j++; const dt = (R[j][0] - R[k][0]) / 1000; if (dt < 0.1 || !/^runup/.test(R[j][1])) continue;
      for (let i = 0; i < B.names.length; i++) { const a = R[k][5][i], c = R[j][5][i]; if (!a[2] || !c[2]) continue; const v = Math.hypot(c[0] - a[0], c[1] - a[1]) / dt; if (v > 3.5) { const key = B.b + ' ' + B.names[i]; hurry[key] = Math.max(hurry[key] || 0, +v.toFixed(1)); } } } }
    // after the gather: a run cycle on the spot (the legs at 1.5 m/s or more, the body under 0.3 m/s across 0.3 s), and a twitch (the body
    // steps back and forth: four or more reversals of its direction of travel in 0.5 s)
    const spot = {}, twitch = {}; for (const B of balls) { const R = B.rec; for (let k = 0; k < R.length; k++) { if (!/^(hit|done)/.test(R[k][1])) continue; let j = k; while (j < R.length - 1 && R[j][0] - R[k][0] < 300) j++; const dt = (R[j][0] - R[k][0]) / 1000; if (dt < 0.25) continue;
      for (let i = 0; i < B.names.length; i++) { const a = R[k][5][i], c = R[j][5][i]; if (!a[2] || !c[2]) continue; const v = Math.hypot(c[0] - a[0], c[1] - a[1]) / dt; if (c[4] >= 1.5 && v < 0.3 && (q => q === '' || q.indexOf('run') >= 0)(c[3].split('/')[1] || '')) { const key = B.b + ' ' + B.names[i] + ' ' + R[k][1]; spot[key] = (spot[key] || 0) + 1; } } }
      for (let i = 0; i < B.names.length; i++) { let rev = [], pd = null; for (let k = 1; k < R.length; k++) { if (!/^(hit|done)/.test(R[k][1])) continue; const a = R[k - 1][5][i], c = R[k][5][i]; if (!a[2] || !c[2]) continue; const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy); if (l < 0.002) continue;
        if (pd && (dx * pd[0] + dy * pd[1]) / (l * pd[2]) < -0.5) { rev.push(R[k][0]); while (rev.length && R[k][0] - rev[0] > 500) rev.shift(); if (rev.length >= 4) { twitch[B.b + ' ' + B.names[i] + ' ' + R[k][1]] = 1; } } pd = [dx, dy, l]; } } }
    out.notes.push('running on the spot ' + Object.keys(spot).length + ': ' + Object.entries(spot).map(([k, v]) => k + ' x' + v).join(', '));
    out.notes.push('twitching ' + Object.keys(twitch).length + ': ' + Object.keys(twitch).join(', '));
    out.notes.push('hurried back ' + Object.keys(hurry).length + ': ' + Object.entries(hurry).map(([k, v]) => k + ' ' + v).join(', '));
    out.notes.push('holds: ' + balls.map(B => B.b + ' ' + B.hold).join(', '));
    out.notes.push('off the mark at the release ' + off.length + ': ' + off.slice(0, 40).join(', '));
    out.notes.push('balls: ' + balls.map(B => B.b + ':' + B.ball + ' ' + B.how + ' [' + B.rec.length + ' frames, last ' + JSON.stringify(B.rec[B.rec.length - 1].slice(0, 4)) + ' paused ' + B.pz + ']').join(', '));
    window.__trBalls = balls; return out; })()` },
  fielding: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim, FD = window.__fieldDir; let looks = 0, badLook = 0, shy = 0, ret = 0, n = 0; const where = [], hows = {};
    M.startGame({ mode: 'free', venue: 'english', attack: ['trundler'], tier: 'advanced', helper: 'Hints' }); await w(800);
    const gaps = [[0.55, -0.85], [-0.5, -0.85], [0.8, -0.55], [-0.8, -0.5], [0.4, -0.9], [0.25, -0.95]];
    for (let b = 0; b < 48 && (n < 10 || !shy); b++) { const [ax, ay] = gaps[b % gaps.length], run = b % 3 === 0;
      for (let i = 0; i < 3000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
      const S = G.S; send({ type: 'hips', hx: 1, hz: 0, open: 0 }); const pr = Sim.predict(S.C, G.seedNow, G.bwNow, 'front', 1, { ax, ay, speed: 0.6 });
      const tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(S.C, 0.6, S.bat.kit) * S.C.hz) : S.releaseTick + 100; let called = false;
      const tB = performance.now(); while (G.S === S && S.phase !== 'done' && performance.now() - tB < 20000) { if (!S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax, ay, speed: 0.6 }); if (run && S.hit && !called) { called = true; send({ type: 'run', call: 'go' }); } await frame(); }
      const P = FD.plan, t0 = performance.now(); { const k = S.result.how.split(' (')[0]; hows[k] = (hows[k] || 0) + 1; }
      if (P && P.throwTo && /fielded|RUN OUT|overthrow/.test(S.result.how)) { n++; if (P.shy) shy++; else ret++;
        const rp = S.result.runPlan, chance = !!(rp && rp.throwErr && rp.throwErr.target === 'stumps') || /^RUN OUT/.test(S.result.how);
        if (P.shy !== chance) fail('ball ' + b + ' (' + S.result.how + '): shy ' + P.shy + ' but run-out chance ' + chance);
        if (!rp && P.shy) fail('ball ' + b + ': a shy at the stumps with no run on');
        while (performance.now() - t0 < 3500) { for (const f of FD.team) if (f.held && f.lookAt) { looks++; const dz = f.lookAt.z, dg = Math.hypot(f.lookAt.x - P.ball[0], -f.lookAt.y - P.ball[1]);
            if (dz < 0.6 || dg < 1.0) { badLook++; if (where.length < 3) where.push(S.result.how + ' look z ' + dz.toFixed(2) + ' from the gather ' + dg.toFixed(2) + ' m'); } } await frame(); } }
      window.__newBall && window.__newBall(); await w(300); }
    if (n < 4) fail('only ' + n + ' fielded balls'); if (!shy) fail('no shy at the stumps seen (results ' + JSON.stringify(hows) + ')'); if (!looks) fail('no fielder held the ball'); if (badLook) fail(badLook + '/' + looks + ' frames with the holder looking down at the ball: ' + where.join(' | '));
    out.notes.push(n + ' fielded balls: ' + shy + ' shies, ' + ret + ' returns; ' + looks + ' held frames; ' + JSON.stringify(hows)); return out; })()` },
  stance: { devices: [['desktop', 0]], js: () => `(async () => { ${BOOT}
    const send = window.__sixesSend, Sim = window.ScoutSim; M.startGame({ mode: 'free', venue: 'english', attack: ['quick'], tier: 'advanced' }); await w(800);
    const R = window.__rigs.find(r => r.kind === 'scout'), v = new (window.__r3scene.position.constructor)(), q = v.clone(); let body = null; R.root.traverse(o => { if (!body && o.isSkinnedMesh && o.name.startsWith('Scout_Body')) body = o; });
    // the torso: the body's skinned vertices weighted to hips, spine, chest and neck, in slices by height around the spine's line
    const names = body.skeleton.bones.map(b => b.name), si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight, trunk = /^(hips|spine|chest|neck)$/, idx = [];
    for (let i = 0; i < si.count; i++) { let bi = si.getX(i), bw = sw.getX(i); for (const [ci, wi] of [[si.getY(i), sw.getY(i)], [si.getZ(i), sw.getZ(i)], [si.getW(i), sw.getW(i)]]) if (wi > bw) { bw = wi; bi = ci; } if (trunk.test(names[bi])) idx.push(i); }
    const inside = (pt) => { const a = R.bones.hips, c = R.bones.neck; a.getWorldPosition(v); c.getWorldPosition(q); const ax = q.clone().sub(v), L = ax.length(); ax.normalize();
      const t = pt.clone().sub(v).dot(ax); if (t < 0 || t > L) return false; const radial = pt.clone().sub(v).addScaledVector(ax, -t), dir = radial.clone().normalize(), rr = radial.length(); let surf = 0;
      for (const i of idx) { body.getVertexPosition(i, q); body.localToWorld(q); const tv = q.clone().sub(v).dot(ax); if (Math.abs(tv - t) > 0.05) continue; const rv = q.clone().sub(v).addScaledVector(ax, -tv); if (rv.length() > 1e-6 && rv.clone().normalize().dot(dir) > 0.94) surf = Math.max(surf, rv.dot(dir)); }
      return surf > 0 && rr < surf - 0.01; };
    const probe = label => { R.root.updateMatrixWorld(true); for (const n of ['handR', 'handL', 'hand_R_prop']) { const b = R.bones[n]; if (!b) continue; b.getWorldPosition(v); const p = v.clone(); if (inside(p)) fail(label + ': ' + n + ' inside the torso'); } };
    for (let i = 0; i < 2000 && !(G.S.phase === 'runup' && G.S.tick > 30); i++) await w(5); probe('stance');
    for (const [hx, ax, ay] of [[1, 0.4, -0.9], [-1, 0.9, -0.3], [1, -0.5, -0.8]]) { for (let i = 0; i < 2000 && !(G.S.phase === 'runup' && G.S.tick > 5); i++) await w(5);
      send({ type: 'hips', hx, hz: 0, open: 0 }); const S = G.S, pr = Sim.predict(S.C, G.seedNow, G.bwNow, hx >= 0 ? 'front' : 'back', hx, { ax, ay, speed: 0.85 }), tSw = pr && pr.cross ? Math.round(pr.cross.tick - Sim.swingDur(S.C, 0.85, S.bat.kit) * S.C.hz) : S.releaseTick + 100;
      let n = 0; const tB = performance.now(); while (G.S === S && S.phase !== 'done' && performance.now() - tB < 20000) { if (!S.bat.swing && S.tick >= tSw - 3) send({ type: 'swing', ax, ay, speed: 0.85 }); if (n++ % 6 === 0) probe('stroke ' + hx + '/' + ax + ' ' + (S.bat.swing ? 'swing' : S.phase) + ' [' + ((window.__batterDbg || {}).clip || '?') + ']'); await frame(); }
      window.__newBall && window.__newBall(); await w(300); }
    out.notes = [...new Set(out.notes)].slice(0, 24); return out; })()` }
};

async function page(device, js) {
  const prof = mkdtempSync(join(tmpdir(), 'sixes-live-')), sz = device === 'phone' ? [390, 844] : [1280, 720];
  const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--hide-scrollbars', `--window-size=${sz[0]},${sz[1]}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let port = 0, wsUrl = null; for (let i = 0; i < 60 && !wsUrl; i++) { try { port = port || +readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; const t = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = t.find(x => x.type === 'page'); if (p) wsUrl = p.webSocketDebuggerUrl; } catch {} if (!wsUrl) await sleep(200); }
    if (!wsUrl) throw new Error('chrome did not start');
    const ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0; const wait = new Map(), errs = [];
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { const x = wait.get(m.id); wait.delete(m.id); m.error ? x.rej(new Error(m.error.message)) : x.res(m.result); } if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 200)); });
    const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; wait.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable');
    if (device === 'phone') { await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
    else await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    // every call the audio engine says, for the appeal check
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { let MA; Object.defineProperty(window, 'MMStudiosAudio', { configurable: true, get() { return MA; }, set(v) { MA = v; const c = v.create; v.create = function (...a) { const E = c.apply(this, a), s = E.say; E.say = function (clips, o) { (window.__says = window.__says || []).push({ t: performance.now(), clips: [].concat(clips).join(',') }); return s.call(this, clips, o); }; return E; }; } }); })();` });
    await send('Page.enable'); await send('Page.navigate', { url }); await sleep(7000);
    const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true, timeout: 600000 });
    if (r.exceptionDetails) return { ok: false, notes: ['page script: ' + JSON.stringify(r.exceptionDetails).slice(0, 300)], errs };
    return { ...r.result.value, errs };
  } finally { chrome.kill(); }
}

let fails = 0;
for (const [name, c] of Object.entries(CHECKS)) { if (only && !only.includes(name)) continue;
  for (const [device, big] of c.devices) { const r = await page(device, c.js(big)), tag = `${name} ${device}${big ? ' Larger text' : ''}`;
    if (!r.ok || r.errs.length) { fails++; console.log(`FAIL ${tag}: ${r.notes.concat(r.errs.slice(0, 2)).join('; ')}`); } else console.log(`PASS ${tag}${r.notes.length ? ' (' + r.notes.join('; ') + ')' : ''}`); } }
console.log(fails ? 'LIVE FIXES CHECK FAILED' : 'LIVE FIXES CHECK PASS'); process.exitCode = fails ? 1 : 0;
