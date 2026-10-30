// The batting lab's page side (tools/batting/lab.mjs, strip.mjs): the virtual clock that goes in before the page loads, and the bot
// batter and recorder that go in after it. See lab.mjs for what they do.
// before the page: the virtual clock. frame(t) runs the frame callbacks at page time t; nothing else moves the clock
export const CLOCK = `(() => { let vt = 0; const real = performance.now.bind(performance); let live = true, t0 = real();
  performance.now = () => live ? real() - t0 : vt; let cbs = [], id = 0;
  window.requestAnimationFrame = f => { cbs.push([++id, f]); return id; }; window.cancelAnimationFrame = i => { cbs = cbs.filter(c => c[0] !== i); };
  window.__vc = { take() { vt = real() - t0; live = false; }, frame(t) { vt = t; const l = cbs; cbs = []; for (const c of l) { try { c[1](t); } catch (e) { console.error(e && e.stack || e); } } }, now: () => vt, live: () => live };
  setInterval(() => { if (live) window.__vc.frame(real() - t0); }, 16); })()`;

// in the page: the bot, the touch stream and the recorder
export const LAB = `(() => {
  const G = window.__G, Sim = window.ScoutSim, C = () => window.__getC(), cv = document.getElementById('c'); cv.setPointerCapture = () => {}; cv.releasePointerCapture = () => {};
  const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = r => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());
  const SK = { first: { sd: 75, bias: 25, spread: 25, ang: 14, gest: 0.35 }, novice: { sd: 55, bias: 15, spread: 20, ang: 10, gest: 0.25 }, median: { sd: 40, bias: 8, spread: 15, ang: 7, gest: 0.18 }, good: { sd: 26, bias: 4, spread: 10, ang: 5, gest: 0.12 }, expert: { sd: 16, bias: 0, spread: 6, ang: 3, gest: 0.07 } };
  const TIER = { Coach: 'beginner', Hints: 'intermediate', Light: 'advanced', Off: 'elite' };
  // the stroke a player picks for the ball (tools/difficulty/sixes.js choose), on the true ball: [aim deg, front foot?]
  const choose = e => { if (e.short) { if (e.z > 1.05 && e.x < 0.25) return [e.z > 1.35 ? -135 : -90, false]; if (e.x > 0.45) return [90, false]; if (e.z > 0.95) return [-90, false]; return [30, false]; } return [e.x > 0.25 ? 40 : e.x < -0.15 ? -35 : 0, true]; };
  const touch = (type, x, y, t, list) => { const e = new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 });
    Object.defineProperty(e, 'timeStamp', { value: t }); if (list) Object.defineProperty(e, 'getCoalescedEvents', { value: () => list.map(s => ({ clientX: s[1], clientY: s[2], timeStamp: s[0] })) }); cv.dispatchEvent(e); };
  const L = window.__lab = { recs: [], cur: null, learned: 25, n: 0 };
  L.config = o => { Object.assign(L, o); L.r = rng(o.seed || 1); const sk = SK[o.skill] || SK.median; L.sk = sk; L.own = sk.bias + gauss(L.r) * sk.spread; G.attack = [o.bowler]; G.tier = TIER[o.helper]; C().wickets = 1e6; C().ballsPerInnings = 1e6; /* the innings never ends (no end card) */ G.seedBase = Math.imul(o.seed, 2654435761) >>> 0; L.level = C().assist.tier[TIER[o.helper]]; };
  const wallOf = (S, F, tick) => F + (tick - S.tick) / C().hz * 1000; // before the contact the sim runs at 1x (checked: rate is recorded)
  function plan(S, F) { const c = C(), bw = S.d.bowler, kit = S.bat.kit, d = S.d, r = L.r, sk = L.sk;
    const front = Sim.predict(c, S.seed, bw, 'front', 0.6), back = Sim.predict(c, S.seed, bw, 'back', -0.7), cr = front.cross || back.cross, crB = back.cross || cr;
    const short = c.stumpsY - d.bounceY >= 8, tr = short ? crB : cr, [aim0, fr] = choose({ short, z: tr.z, x: tr.x - (c.batX || 0) });
    let aim = aim0; if (!fr && Math.abs(aim) < 76) aim = 80; // React: a back-foot flick goes across or down the screen (the bot's back-foot punch cannot be played: it becomes a cut)
    aim += gauss(r) * sk.ang; const rad = aim * Math.PI / 180, ax = Math.sin(rad), ay = -Math.cos(rad), hx = Math.cos(rad) > 0.25 ? 0.6 : -0.7;
    // the screen angle that reactFlick reads as this aim for the camera on show (it turns the screen angle by where screen-up points, and mirrors)
    const D2W = window.__sixesEnv && window.__sixesEnv.dragToWorld, cdeg = v => Math.atan2(v[0], -v[1]) * 180 / Math.PI, wrap = a => ((a + 540) % 360) - 180;
    const upDeg = D2W ? cdeg(D2W(0, -1)) : 0, mir = D2W ? wrap(cdeg(D2W(1, 0)) - upDeg) < 0 : false, scr = wrap(mir ? upDeg - aim : aim - upDeg);
    const P2 = Sim.predict(c, S.seed, bw, hx >= 0 ? 'front' : 'back', hx, { ax, ay, gram: Sim.grammar(c, hx, Sim.needHips(aim)[0], ax, ay, 0.7, 0, 0) }), ct = (P2.cross || cr).tick;
    const errMs = L.own + gauss(r) * sk.sd, ideal = ct - Sim.swingTime(c, { react: true }, kit) * c.hz, target = ideal + errMs / 1000 * c.hz;
    const len = Math.max(70, Math.min(260, 140 * (1 + gauss(r) * sk.gest))), dur = Math.max(45, Math.min(160, 85 + gauss(r) * 20));
    return { aim: +aim.toFixed(1), scr: +scr.toFixed(1), intent: aim0, fr, hx, ct, ideal, target, errMs: +errMs.toFixed(1), len: +len.toFixed(0), dur: +dur.toFixed(0), short };
  }
  // one frame of the bot, before the page's frame: plan at the release, touch down, then the flick's samples up to this frame
  L.before = F => { const S = G.S, c = C(), dtF = 1000 / L.fps; if (!S) return; let cur = L.cur;
    if (!cur || cur.S !== S) { if (cur) L.close(); cur = L.cur = { S, ball: L.n++, rows: [], bowler: S.d.bowler, helper: L.helper, fps: L.fps, skill: L.skill }; S.C.assistLevel = L.level; }
    if (S.phase === 'done') return;
    if (!cur.plan && S.tick >= S.releaseTick) { cur.plan = plan(S, F); cur.down = F; cur.p0 = [innerWidth * 0.62, innerHeight * 0.62]; touch('pointerdown', cur.p0[0], cur.p0[1], F); cur.sent = 0; cur.ph = L.r() * (1000 / L.dig); }
    const p = cur.plan; if (!p) return;
    if (S.b2 && !cur.b2set && S.b2.read) { cur.b2set = true; window.__sixesSend({ type: 'intent', dir: p.aim, mode: 'attack' }); } // v32: the plan (a slide), then the flick commits it
    if (S.b2 && p.b2t == null && cur.b2set) { const ic = Sim.idealCommit(S); if (ic != null) { p.b2t = ic; p.target = ic + p.errMs / 1000 * c.hz; } }
    if (S.b2 && p.b2t == null) return;
    if (cur.onset == null) { const rate = G.lastRate || 1, tw = F + (p.target - S.tick) / c.hz * 1000 / Math.max(0.05, rate), on = tw - L.learned; if (on < F + dtF) cur.onset = Math.max(on, F - 1); }
    if (L.gesture === 'lift' && !cur.up) { // C1: the thumb slides slowly to aim (well under the flick speed), rests, and lifts at the onset: the lift is the swing
      const per = 1000 / L.dig, rad = p.scr * Math.PI / 180, ex = Math.sin(rad), ey = -Math.cos(rad), list = [], s0 = cur.down + 120, D = 90;
      for (let k = cur.sent; ; k++) { const ts = s0 + cur.ph + k * per; if (ts > F - 1 || ts > s0 + 260) break; const u = Math.min(1, (ts - s0) / 240), s = D * u; list.push([ts, cur.p0[0] + ex * s, cur.p0[1] + ey * s]); cur.sent = k + 1; }
      if (list.length) { const l = list[list.length - 1]; touch('pointermove', l[1], l[2], l[0], list); }
      if (cur.onset != null && F >= cur.onset) { touch('pointerup', cur.p0[0] + ex * D, cur.p0[1] + ey * D, Math.min(F - 1, cur.onset)); cur.up = true; } return; }
    if (cur.onset != null && !cur.up) { const per = 1000 / L.dig, rad = p.scr * Math.PI / 180, ex = Math.sin(rad), ey = -Math.cos(rad), list = [];
      for (let k = cur.sent; ; k++) { const ts = cur.onset + cur.ph + k * per; if (ts > F - 1) break; const u = Math.min(1, (ts - cur.onset) / p.dur), s = p.len * (10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5);
        list.push([ts, cur.p0[0] + ex * s, cur.p0[1] + ey * s]); cur.sent = k + 1; }
      if (list.length) { const l = list[list.length - 1]; touch('pointermove', l[1], l[2], l[0], list); }
      if (F > cur.onset + p.dur + 250) { const l = [cur.p0[0] + ex * p.len, cur.p0[1] + ey * p.len]; touch('pointerup', l[0], l[1], F - 1); cur.up = true; } }
  };
  // after the page's frame: the record of this frame
  L.after = F => { const cur = L.cur, S = G.S; if (!cur || cur.S !== S || !cur.plan) return; const D = window.__batterDbg || {}, B = window.__batLab ? window.__batLab() : null, sw = S.bat.swing;
    if (cur.reg == null && G.drag && G.drag.react && typeof G.drag.react === 'object') { cur.reg = F; cur.readAt = G.drag.react.at; cur.cell = G.drag.react.cell; cur.info = G.drag.react.info; }
    if (S.hit && cur.hitF == null) cur.hitF = F;
    if (cur.rows.length < 400 && (!S.hit || S.tick - S.hit.tick < 0.5 * C().hz)) cur.rows.push([+F.toFixed(2), S.tick, S.phase, +(G.lastRate ?? 1).toFixed(3), sw ? sw.tick : null, sw ? (sw.back || 0) : null, S.hit ? S.hit.tick : null, D.clip || null, D.time == null ? null : +D.time.toFixed(4), B && B.tc,
      B ? B.s.map(v => +v.toFixed(4)) : null, B ? B.b.map(v => +v.toFixed(4)) : null, B && B.sim ? B.sim.map(v => +v.toFixed(4)) : null]);
  };
  L.close = () => { const cur = L.cur, S = cur.S; if (!cur.plan) return; const D = S.debug || {};
    L.recs.push({ ball: cur.ball, bowler: cur.bowler, helper: cur.helper, fps: cur.fps, skill: cur.skill, plan: cur.plan, down: cur.down, onset: cur.onset, reg: cur.reg, readAt: cur.readAt, cell: cur.cell, info: cur.info, learned: +L.learned.toFixed(1),
      hz: C().hz, releaseTick: S.releaseTick, sw: S.bat.swing ? { tick: S.bat.swing.tick, back: S.bat.swing.back || 0, gram: S.bat.swing.gram || null } : null, hit: S.hit ? S.hit.tick : null,
      contact: D.contact || null, shot: D.shot || null, timingErrMs: D.timingErrMs ?? null, result: S.result ? S.result.how : null, rows: cur.rows });
    // the player learns the game's delay from the start of the flick to the swing (the sim's swing start, back-dated)
    if (S.bat.swing && cur.onset != null && cur.rows.length) { const r0 = cur.rows.find(r => r[3] >= 0.99) || cur.rows[0], off = r0[0] - r0[1] / C().hz * 1000, sTick = S.bat.swing.tick - (S.bat.swing.back || 0), obs = off + sTick / C().hz * 1000 - cur.onset; if (Math.abs(obs) < 200) L.learned = 0.7 * L.learned + 0.3 * obs; } };
  // run frames until n more balls are done; the sim is stepped to the end of a ball (no frames) 0.5 s after its contact
  // one frame: the bot, the page's frame, the record; the sim is stepped to the end of a ball (no frames) 0.5 s after its contact
  L.tick = () => { const F = L.F = (L.F ?? window.__vc.now()) + 1000 / L.fps; L.before(F); window.__vc.frame(F); L.after(F);
    const S = G.S; if (S && S.phase !== 'done' && S.hit && S.tick - S.hit.tick > 0.5 * C().hz) { while (S.phase !== 'done' && S.tick < 40 * C().hz) Sim.step(S); }
    if (S && S.phase === 'done') { if (L.cur && L.cur.S === S && L.cur.plan) { L.close(); L.cur = { S, plan: null, rows: [] }; } G.ball = (G.ball | 0) + 1; if (window.__newBall) window.__newBall(); } // a new delivery each ball (seedFor(G.ball))
    return F; };
  // run frames until n more balls are done
  L.run = async n => { const goal = L.recs.length + n; let guard = 0;
    while (L.recs.length < goal && guard++ < 200000) { L.tick(); if (guard % 30 === 0) await new Promise(r => setTimeout(r, 0)); }
    return L.recs.length; };
  return true; })()`;

