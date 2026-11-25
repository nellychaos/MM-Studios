// Playability smoke for Scout Kick: plays the default URL like a player in headless Chrome (real pointer pulls, the type chips, Go, the cards)
// and reports what stops play. Free eleven possessions, Daily days (date overridden), every Tutorial lesson.
//   node --experimental-websocket kick/tools/smoke.mjs [--url https://host/kick/] [--size 390x844] [--eleven 10] [--daily 5] [--tut] [--shots dir] [--query move=v1]
//   [--eseed N] starts the first free eleven possession from seed N; [--policy bot] aims every eleven touch at the bot's own pick (the patient best option)
// Counts: soft locks, kicks that did not fire, receives that never resolved (over 14 s of game time in flight), stuck balls, drawn bodies that jump
// further than they can move in the game time that passed (teleports) or spin round in one frame (flips), overlapping bodies, frames with the ball
// off screen while in play, spacing (frames with two drawn bodies under 0.8 m, mate pairs within 2 m per frame, carrier to ball at the decide frame), console errors, Daily record ends that differ from what was played, and frame times (early against late half).
// Exit code 1 when any blocking count is not zero. Frame times under software GL are slow and only compared with themselves.
import { serve, launch } from '../../tools/mechanics/cdp.mjs';
import fs from 'fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const [W, H] = String(arg('size', '390x844')).split('x').map(Number), NE = +arg('eleven', 0), ND = +arg('daily', 0), TUT = !!arg('tut', false), SHOTS = arg('shots', null), Q = arg('query', '');
const ESEED = +arg('eseed', 0), POL = arg('policy', null), all = !NE && !ND && !TUT, nE = all ? 10 : NE, nD = all ? 5 : ND, doT = all || TUT;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const srv = arg('url', null) ? null : await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), base = arg('url', null) || srv.url + '/kick/';
const { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 600 });
const ev = async (expr, ms = 60000) => page.eval(expr, ms);
const R = { base, size: `${W}x${H}`, elevenPoss: [], touches: 0, kicks: 0, kickFail: [], unresolved: [], softlock: [], possessions: 0, ends: {}, goals: 0, daily: [], tut: [], notes: [], outcomes: [] };
let shotN = 0; const snap = async name => { if (!SHOTS) return; try { await page.shot(`${SHOTS}/${String(++shotN).padStart(3, '0')}-${name}.png`); } catch (e) { /* closing */ } };
/* the trace: what is drawn each frame, against the game time that passed */
const HOOK = `(() => { if (window.__pt) return 1; const K = window.__kick, ST = K.ST, R = K.R3, cam = K.cam, v = cam.position.clone();
  const T = window.__pt = { frames: 0, ms: [], teleS: 0, flipS: 0, overlap: 0, offscreen: 0, stuck: 0, ev: [], last: performance.now(), prev: null, prevSim: null, still: null, pairs: {} };
  const push = e => { if (T.ev.length < 300) T.ev.push(e); }, simT = () => ST.W ? ST.W.t : (ST.T0 || 0) + (ST.clock || 0), old = R.render.bind(R);
  R.render = function (scene, c) { if (!K.ballMesh) scene.traverse(o => { if (!K.ballMesh && o.isMesh && o.geometry && o.geometry.type === 'SphereGeometry' && o.geometry.parameters.radius < .2) K.ballMesh = o; });
    const now = performance.now(); if (T.frames++) T.ms.push(now - T.last); T.last = now; if (T.ms.length > 40000) T.ms.shift();
    try { const st = simT(), sdt = T.prevSim == null ? 0 : Math.max(0, st - T.prevSim); T.prevSim = st; const cur = {}, ph = ST.phase, live = ph === 'anim' || ph === 'live' || ph === 'draw' || ph === 'plan';
      [...(ST.att || []).map((p, i) => ['A' + i, p]), ...(ST.def || []).map((p, i) => ['D' + i, p]), ['K', ST.keeper]].forEach(([k, p]) => { if (p && p.root && p.root.visible) cur[k] = [p.root.position.x, p.root.position.z, p.root.rotation.y]; });
      if (T.prev && live && T.prevPhase === ph) for (const k in cur) { const o = T.prev[k]; if (!o) continue; const q = cur[k], d = Math.hypot(q[0] - o[0], q[1] - o[1]);
        if (d > 9.5 * sdt + .3) { T.teleS++; push({ kind: 'tele', k, d: +d.toFixed(2), sdt: +sdt.toFixed(3), st: +st.toFixed(2), ph }); }
        let dd = q[2] - o[2]; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); if (Math.abs(dd) > 12 * sdt + .6) { T.flipS++; push({ kind: 'flip', k, st: +st.toFixed(2), ph }); } }
      if (live) { const ks = Object.keys(cur); T.liveF = (T.liveF || 0) + 1; let c80 = false; for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = cur[ks[i]], b = cur[ks[j]], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < .8) c80 = true; if (d < 2 && ks[i][0] === 'A' && ks[j][0] === 'A') T.mates2 = (T.mates2 || 0) + 1; } if (c80) T.close80 = (T.close80 || 0) + 1;
        const W = ST.W, bm0 = K.ballMesh; if (ST.frozen && (ph === 'live' || ph === 'plan') && W && W.held && W.h >= 0 && bm0 && cur['A' + W.h]) { const key = ST.mid + ':' + W.dec.length, q = cur['A' + W.h], g = Math.hypot(q[0] - bm0.position.x, q[1] - bm0.position.z); T.cb = T.cb || {}; if (T.cb[key] == null) T.cb[key] = g; T.cbMax = Math.max(T.cbMax || 0, g); } }
      if (live) { const ks = Object.keys(cur); for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = cur[ks[i]], b = cur[ks[j]]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < .45) { const key = ks[i] + ks[j]; if (!(T.pairs[key] > st - 2)) { T.pairs[key] = st; T.overlap++; push({ kind: 'overlap', a: ks[i], b: ks[j], st: +st.toFixed(2), ph }); } } } }
      const Wd = ST.W, bmL = K.ballMesh; if (Wd && ph === 'anim' && Wd.A) { /* drawn against sim: how far a drawn man trails his body in the sim, and drawn ball jumps faster than the ball */
        Wd.A.forEach((a, i) => { const q = cur['A' + i]; if (!q) return; const l = Math.hypot(q[0] - a.p[0], q[1] - a.p[1]); if (l > 6) return; T.lagN = (T.lagN || 0) + 1; T.lagS = (T.lagS || 0) + l; if (l > .5) T.lag05 = (T.lag05 || 0) + 1; T.lagMax = Math.max(T.lagMax || 0, l); });
        if (bmL) { const bq = [bmL.position.x, bmL.position.z], bs = Math.hypot(Wd.ball.v[0], Wd.ball.v[1], Wd.ball.v[2]); if (T.pb && sdt > 0 && sdt < .2) { const d = Math.hypot(bq[0] - T.pb[0], bq[1] - T.pb[1]); T.ballF = (T.ballF || 0) + 1; if (d > Math.max(bs, T.pbs || 0) * sdt + .25) { T.ballSnap = (T.ballSnap || 0) + 1; push({ kind: 'ballsnap', d: +d.toFixed(2), sp: +bs.toFixed(1), st: +st.toFixed(2) }); } } T.pb = bq; T.pbs = bs; } } else T.pb = null;
      const bm = K.ballMesh; if (live && bm) { v.set(bm.position.x, bm.position.y, bm.position.z).project(cam); if (Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02 || v.z > 1) { if (T.offscreen++ % 30 === 0) push({ kind: 'offscreen', st: +st.toFixed(2), ph }); } }
      if (ph === 'anim' && ST.W && !ST.W.held && !ST.W.end) { const bv = ST.W.ball.v; if (Math.hypot(bv[0], bv[2]) < .3) { if (T.still == null) T.still = st; else if (st - T.still > 3) { T.stuck++; push({ kind: 'stuck', st: +st.toFixed(2) }); T.still = st; } } else T.still = null; } else T.still = null;
      T.prev = cur; T.prevPhase = ph; } catch (e) { push({ kind: 'hookerr', msg: String(e).slice(0, 120) }); }
    return old(scene, c); }; return 1; })()`;
const ST = () => ev(`(() => { const S = __kick.ST, on = id => document.getElementById(id).classList.contains('on');
  return { ph: S.phase, frozen: !!S.frozen, waitTo: S.waitTo, t: S.W ? S.W.t : (S.T0 || 0) + (S.clock || 0), go: on('goPlay'), rv: on('review'), endc: on('end'), tutEnd: on('tutEnd'), title: on('title'), goKick: getComputedStyle(document.getElementById('goKick')).display !== 'none', mode: S.mode }; })()`);
async function mouse(type, x, y) { await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse' }); }
async function click(sel) { const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? [b.x + b.width / 2, b.y + b.height / 2] : null; })()`);
  if (!r) { R.notes.push('not clickable ' + sel); return false; } await mouse('mouseMoved', r[0], r[1]); await mouse('mousePressed', r[0], r[1]); await mouse('mouseReleased', r[0], r[1]); return true; }
async function load() { await page.goto(base + (Q ? (base.includes('?') ? '&' : '?') + Q : '')); for (let i = 0; i < 400 && !(await ev('!!window.__kickReady && !!window.__kick && __kick.ready()')); i++) await sleep(150); await ev(HOOK); }
/* a target like a player would pick, then the pull on screen that asks for it (the pull is read as if it began on the ball) */
async function pickAim(policy, forced) { return ev(`(() => { const policy = ${JSON.stringify(policy)}; let A = ${JSON.stringify(forced || null)}, L0 = null; const K = __kick, S = K.ST, M = S.M, h = S.W ? S.W.h : S.res.h, T = S.T0 + S.clock, B = S.S.ball;
  L0 = (K.G.options(M, T, S.ev, h).list || []); if (!A && policy === 'bot') { const E = K.G.options(M, T, S.ev, h), o = K.RU.patient(E); if (o) { const a = K.RU.aimFor(E.B, o, o.kind === 'carry' ? { type: 'carry' } : {}).aim; A = { dx: a.dx, dz: a.dz, type: a.type === 'ground' ? 'auto' : a.type, kind: o.kind }; } }
  if (!A) { const L = L0.filter(o => o.target && o.kind !== 'carry'), dist = Math.hypot(B[0], B[1]), shot = L.find(o => o.kind === 'shot'), by = (a, b) => (b.value || 0) - (a.value || 0); let o = null, type = 'auto';
    if (shot && dist < 25) { o = shot; type = 'shot'; } /* a player shoots when a chance is offered inside 25 m, whatever the plan */
    else if (policy === 'through') { o = L.filter(x => x.kind !== 'shot' && x.target[1] > B[1] + 6).sort(by)[0]; type = 'through'; }
    else if (policy === 'cross' && Math.abs(B[0]) > 12) { o = L.filter(x => x.kind !== 'shot' && Math.abs(x.target[0]) < 12 && x.target[1] > -18).sort(by)[0]; type = 'lofted'; }
    if (!o) { o = L.filter(x => x.kind !== 'shot').sort(by)[0]; type = 'auto'; } if (!o) return null;
    const tg = type === 'shot' ? [Math.max(-2.5, Math.min(2.5, o.target[0])), 0] : o.target; A = { dx: tg[0] - B[0], dz: tg[1] - B[1], type, kind: o.kind }; }
  const L = Math.hypot(A.dx, A.dz), ux = A.dx / L, uz = A.dz / L, cam = K.cam, p = cam.position.clone(), q = cam.position.clone(); p.set(B[0], 0, B[1]).project(cam); q.set(B[0] - ux * 6, 0, B[1] - uz * 6).project(cam);
  const sx = (p.x * .5 + .5) * innerWidth, sy = (-p.y * .5 + .5) * innerHeight, ex = (q.x * .5 + .5) * innerWidth, ey = (-q.y * .5 + .5) * innerHeight, dl = Math.hypot(ex - sx, ey - sy) || 1, full = .34 * Math.min(innerWidth, innerHeight);
  const px = A.type === 'carry' ? full * Math.min(1, (L - 1.5) / 12.5) : full * Math.pow(Math.max(.02, (Math.min(L, 44) - 2) / 46), 1 / 1.15);
  return { A, offered: !!(L0 && L0.some(o => o.kind === 'shot')), dir: [(ex - sx) / dl, (ey - sy) / dl], px: Math.max(14, px) }; })()`); }
async function settle(limitMs = 240000) { const w0 = Date.now(); let s, t0 = null;
  while (Date.now() - w0 < limitMs) { s = await ST(); if (s.rv || s.endc || s.tutEnd || s.title || s.go) return s; if ((s.ph === 'live' || s.ph === 'plan') && s.frozen && s.waitTo == null) return s;
    if (t0 == null) t0 = s.t; if (s.ph === 'anim' && s.t - t0 > 14) { R.unresolved.push({ s }); await snap('unresolved'); return { ...s, stall: 'unresolved' }; } await sleep(120); }
  const f0 = await ev('window.__pt ? __pt.frames : 0'); await sleep(2000);
  const x = await ev(`(() => { const S = __kick.ST, W = S.W, c = [...document.querySelectorAll('.card.on')].map(e => e.id); return { framesIn2s: (window.__pt ? __pt.frames : 0) - ${f0}, cards: c, acc: S.acc, rate: S.rate, v2go: S.v2go, t: W && W.t, end: W && W.end, pend: !!(W && W._pend), held: W && W.held, carry: !!(W && W.carry), h: W && W.h, ball: W && W.ball.p, bv: W && W.ball.v, limit: S.M && S.M.limit, dec: W && W.dec.length }; })()`);
  R.softlock.push({ s, x }); await snap('softlock'); return { ...s, stall: 'softlock' }; }
async function touch(policy, forced) { const g = await pickAim(policy, forced); if (!g) { R.notes.push('no option'); return 'noopt'; }
  await click(`#types button[data-t="${g.A.type === 'auto' ? 'auto' : g.A.type}"]`);
  const x0 = W * .5, y0 = H * .45, x1 = x0 + g.dir[0] * g.px, y1 = y0 + g.dir[1] * g.px; await mouse('mouseMoved', x0, y0); await mouse('mousePressed', x0, y0);
  for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10); await sleep(25); } await mouse('mouseReleased', x1, y1); await sleep(150);
  const s = await ST(); if (!(s.ph === 'plan' && s.goKick)) { R.kickFail.push({ why: 'the pull made no plan', s, A: g.A }); await snap('noplan'); return 'nokick'; }
  const b0 = await ev('(() => { const W = __kick.ST.W; return W ? [W.ball.p[0], W.ball.p[2], W.dec.length] : null; })()'); await click('#goKick'); R.touches++;
  let fired = false; for (let i = 0; i < 40 && !fired; i++) { await sleep(100); fired = await ev(`(() => { const S = __kick.ST, b0 = ${JSON.stringify(b0)}; if (!S.W || !b0) return S.phase === 'anim'; return S.W.dec.length > b0[2] || Math.hypot(S.W.ball.p[0] - b0[0], S.W.ball.p[2] - b0[1]) > .4 || S.phase === 'anim'; })()`); }
  if (!fired) { R.kickFail.push({ why: 'Go did not kick', s: await ST(), A: g.A }); await snap('nokick'); return 'nokick'; }
  R.kicks++; await settle(); const o = await ev('(() => { const W = __kick.ST.W; return W ? { end: W.end, out: W.out, h: W.h } : null; })()'); R.outcomes.push({ type: g.A.type, L: +Math.hypot(g.A.dx, g.A.dz).toFixed(1), offered: g.offered, ...o }); return o ? { ...o, offered: g.offered } : o; }
async function eleven(n) { await load(); await snap('title'); await click('#pFree'); await sleep(400); if (ESEED) { await ev(`(() => { __kick.ST.mode = 'eleven'; __kick.startMoment(__kick.G.eleven(${ESEED}, { difficulty: __kick.ST.diff || .5 })); return 1; })()`, 60000); await sleep(400); } const pol = ['best', 'through', 'cross', 'pass', 'best']; let poss = 0, k = 0, guard = 0;
  while (poss < n && guard++ < n * 30) { const s = await settle(); if (s.stall) { await ev('__kick.ST.mode = "eleven"; document.getElementById("next").click()'); poss++; continue; }
    if (s.go) { await click('#goPlay'); await sleep(300); continue; } if (s.rv) { await click('#rvGo'); await sleep(300); continue; }
    if (s.endc) { const e = await ev('__kick.ST.res.end'); R.ends[e] = (R.ends[e] || 0) + 1;
      const es = await ev(`(() => { const r = __kick.ST.res, M = __kick.ST.M; let how = M.start === 'counter' ? 'start' : 'none'; if (how === 'none') for (const x of (r.ev || [])) { if (x.kind === 'flight' && x.recv != null && x.to && x.to[1] > -50) { how = Math.hypot(x.to[0] - x.from[0], x.to[1] - x.from[1]) >= 30 ? 'long' : 'short'; break; } if (x.kind === 'carry' && x.to && x.to[1] > -50) { how = 'short'; break; } } return how; })()`); if (R.elevenPoss.length) R.elevenPoss[R.elevenPoss.length - 1].escape = es; if (e === 'goal') R.goals++; poss++; R.possessions++; if (poss <= 2 || e === 'goal') await snap('end-' + e); await click('#next'); await sleep(400); k = 0; continue; }
    if (s.ph === 'live' || s.ph === 'plan') { if (k === 0) { const st = await ev(`(() => { const M = __kick.ST.M, W = __kick.ST.W; return { start: M.start || 'old', inHalf: (W ? W.D.map(d => d.p[1]) : M.D.map(d => d.z)).filter(z => z < -50).length }; })()`); if (!R.elevenPoss.some(x => x.start === st.start)) await snap('start-' + st.start); R.elevenPoss.push(st); }
      if (k === 0 && poss < 2) await snap(`p${poss}-decide`); const r = await touch(POL || (k > 5 ? 'best' : pol[(poss + k) % pol.length])); k++; if (poss < 2 && (k < 4 || POL)) await snap(`p${poss}-t${k}`); if (r === 'nokick' || r === 'noopt') await touch('best', { dx: 0, dz: 4, type: 'carry' }); continue; }
    await sleep(200); } }
async function daily(n) { for (let d = 0; d < n; d++) { const key = new Date(Date.UTC(2026, 10, 16 + d)).toISOString().slice(0, 10); await load(); await ev(`localStorage.removeItem('kick.v2'); MMStudios.dateKey = () => '${key}'; 1`);
  await click('#pDaily'); await sleep(400); const day = { key, touches: 0, shot: false, end: null }; let guard = 0, k = 0;
  while (guard++ < 40) { const s = await settle(); if (s.stall) { day.end = 'stall'; break; } if (s.go) { await click('#goPlay'); await sleep(300); continue; } if (s.rv) { await click('#rvGo'); await sleep(300); continue; }
    if (s.endc) { const e = await ev('({ end: __kick.ST.res.end, rec: __kick.ST.rec })'); day.end = e.end; day.score = e.rec && e.rec.score; day.recEnd = e.rec && e.rec.end; if (day.recEnd !== day.end) R.notes.push(`daily ${key} record ${day.recEnd} against played ${day.end}`); await snap('daily-' + key); break; }
    if (s.ph === 'live' || s.ph === 'plan') { const o = await touch(k > 3 ? 'best' : ['through', 'best', 'cross', 'best'][k % 4]); k++; day.touches++; if (o && o.offered) day.offered = true; if (o && ['goal', 'saved', 'wide', 'over'].includes(o.end)) day.shot = true; continue; } await sleep(200); }
  R.daily.push(day); } }
async function tut() { await load(); const n = await ev('__kick.TUT.LESSONS.length');
  for (let i = 0; i < n; i++) { await ev('localStorage.clear(); 1'); if (i === 0) await click('#pTut'); else await ev('__kick.tutMenu(); 1'); await sleep(300); await click(`#tutList button:nth-child(${i + 1})`); await sleep(400);
    const demo = await ev(`__kick.TUT.LESSONS[${i}].demo || []`), L = { id: await ev(`__kick.TUT.LESSONS[${i}].id`), touches: 0, result: null }; let k = 0, guard = 0;
    while (guard++ < 16) { const s = await settle(); if (s.stall) { L.result = 'stall'; break; } if (s.go) { await click('#goPlay'); await sleep(300); continue; } if (s.rv) { await click('#rvGo'); await sleep(300); continue; }
      if (s.tutEnd) { L.result = await ev('document.getElementById("tutTitle").textContent + " | " + document.getElementById("tutLine").textContent'); await snap('tut-' + L.id); break; }
      if (s.ph === 'live' || s.ph === 'plan') { const a = demo[k]; await touch('best', a ? { dx: a.dx, dz: a.dz, type: a.type } : null); k++; L.touches++; continue; } await sleep(200); }
    R.tut.push(L); } }
const t0 = Date.now();
try { if (nE) await eleven(nE); if (nD) await daily(nD); if (doT) await tut(); } catch (e) { R.notes.push('driver ' + String(e).slice(0, 200)); await snap('driver-error'); }
try { R.trace = await ev(`(() => { const T = window.__pt; if (!T) return null; const ms = T.ms.slice().sort((a, b) => a - b), q = f => +(ms[Math.floor(ms.length * f)] || 0).toFixed(1), h = T.ms.length >> 1, avg = a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : 0;
  return { frames: T.frames, p50: q(.5), p95: q(.95), early: avg(T.ms.slice(0, h)), late: avg(T.ms.slice(h)), tele: T.teleS, flip: T.flipS, overlap: T.overlap, close80: T.liveF ? +(100 * (T.close80 || 0) / T.liveF).toFixed(1) : 0, mates2: T.liveF ? +((T.mates2 || 0) / T.liveF).toFixed(3) : 0, cbN: T.cb ? Object.keys(T.cb).length : 0, cbMean: T.cb ? +(Object.values(T.cb).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(T.cb).length)).toFixed(2) : 0, cbOver1: T.cb ? Object.values(T.cb).filter(x => x > 1).length : 0, cbMax: +(T.cbMax || 0).toFixed(2), offscreen: T.offscreen, stuck: T.stuck, lag: { mean: T.lagN ? +(T.lagS / T.lagN).toFixed(3) : 0, over05pct: T.lagN ? +(100 * (T.lag05 || 0) / T.lagN).toFixed(2) : 0, max: +(T.lagMax || 0).toFixed(2) }, ballSnap: T.ballSnap || 0, ballFrames: T.ballF || 0, ev: T.ev.slice(0, 60) }; })()`); } catch (e) { R.notes.push('trace unread'); }
R.errors = page.errors.filter(e => !/favicon|Failed to load resource/.test(e)); R.wallS = Math.round((Date.now() - t0) / 1000);
const tr = R.trace || {}, mism = R.daily.filter(d => d.recEnd !== d.end).length;
const sum = { size: R.size, touches: R.touches, kicks: R.kicks, kickFail: R.kickFail.length, unresolved: R.unresolved.length, softlock: R.softlock.length, possessions: R.possessions, ends: R.ends, goals: R.goals,
  daily: R.daily.map(d => `${d.key} ${d.end}${d.shot ? ' shot' : d.offered ? ' offered' : ''}`), dailyMismatch: mism, eleven: (() => { const T = {}; for (const x of R.elevenPoss) { const t = T[x.start] || (T[x.start] = { n: 0, inHalf: 0, short: 0, long: 0, none: 0, start: 0 }); t.n++; t.inHalf += x.inHalf; if (x.escape) t[x.escape]++; } for (const k in T) T[k].inHalf = +(T[k].inHalf / T[k].n).toFixed(1); return T; })(), tut: R.tut.map(l => `${l.id} ${(l.result || '').split(' | ')[0]}`), errors: R.errors.length, tele: tr.tele, flip: tr.flip, overlap: tr.overlap, spacing: { close80pct: tr.close80, mates2m: tr.mates2, decideCarrierBall: { n: tr.cbN, mean: tr.cbMean, over1m: tr.cbOver1, max: tr.cbMax } }, offscreen: tr.offscreen, stuck: tr.stuck, lag: tr.lag, ballSnap: tr.ballSnap, ballFrames: tr.ballFrames, frameMs: { p50: tr.p50, p95: tr.p95, early: tr.early, late: tr.late }, wallS: R.wallS };
if (SHOTS) fs.writeFileSync(`${SHOTS}/smoke.json`, JSON.stringify(R, null, 1));
console.log(JSON.stringify(sum, null, 1)); if (R.errors.length) console.log(R.errors.slice(0, 5).join('\n'));
const bad = sum.kickFail + sum.unresolved + sum.softlock + sum.errors + (sum.stuck || 0) + mism + R.tut.filter(l => l.result === 'stall').length;
console.log(bad ? `SMOKE FAIL ${bad}` : 'SMOKE PASS'); close(); if (srv) srv.close(); process.exit(bad ? 1 : 0);
