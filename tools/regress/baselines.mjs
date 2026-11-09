#!/usr/bin/env node
// Screenshot baselines for Scout Smash and Scout Sixes (REGRESSION.md). Each game runs in a throwaway headless Chrome (tools/smoke.mjs
// launch: its own free port and temp profile, killed at the end), served from this checkout on a free port, at phone size (375x812,
// touch) and desktop size (1280x800). The clock is fixed and Math.random is seeded (clock.mjs), and each moment starts from a state the
// tool sets through the games' own debug hooks, then steps a fixed number of frames. So a frame is the same on every run, and a change
// in a frame is a change in the game.
//   node tools/regress/baselines.mjs                       compare every moment with tools/regress/baselines/*.png
//   node tools/regress/baselines.mjs --update              write the baselines (after a change you want; look at them first)
//   --game smash|sixes   --only phone|desktop   --moment <name,name>   --out <dir> (the frames and the diff images; default a temp dir)
// A failed moment writes <out>/<name>.png (this run), <name>.diff.png (the baseline dimmed, the changed pixels red) and prints the
// share of changed pixels and the largest changed patch. Exit 1 on any difference or error.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage, sleep } from '../smoke.mjs';
import { serve } from '../mechanics/cdp.mjs';
import { clock } from './clock.mjs';
import { heavyLock } from './lock.mjs';
import { decode, encode, compare, half } from './png.mjs';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = process.env.MMS_ROOT || path.resolve(HERE, '../..'), BASE = path.join(HERE, 'baselines');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; }, flag = n => argv.includes('--' + n);
const UPDATE = flag('update'), ONLY = opt('only'), GAME = opt('game'), MOMENTS = opt('moment') ? opt('moment').split(',') : null;
const OUT = opt('out') || fs.mkdtempSync(path.join(os.tmpdir(), 'mms-baselines-'));
const SIZES = {
  phone: { width: 375, height: 812, dpr: 1, mobile: true, cpu: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' },
  desktop: { width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1, half: true } // kept and compared at 640x400 (a quarter of the bytes in git)
};
const F = 1000 / 60; // one frame at 60 Hz

// ---------- the moments ----------
// Each moment: the page (its URL query), and `set`, page code that puts the game in the moment and steps its frames. It returns a note
// (or throws). `wait` is real time for the game's own timers (a result card that opens after a delay) before the shot.
const smashReset = `const G = window.__smash, A = G.api; window.__rn.seed(1); G.botRand = window.SmashSim.rng(7); G.acc = 0; G.last = window.__rn.now();`; // acc: the frame-time remainder the loading frames left
const smashMatch = `${smashReset} G.demo = true; A.startMatch({ mode: 'match', opp: 'dusty', surface: 'hard', format: 'tiebreak' }); const S = () => G.S;`;
const SMASH = {
  page: '/smash/index.html',
  ready: `window.__smash && window.SmashR3 && (window.SmashR3.ready || window.SmashR3.failed) && document.querySelector('#s-title.on [data-play]')`,
  moments: [
    { name: 'title', set: `${smashReset} const P = MMStudiosGames.today('smash'); G.baseSeed = P.seed ^ 0x5f3759df; G.pointNo = 0; A.newPoint(); window.__rn.step(150); return G.S.phase;` },
    ...[[0, 'move'], [3, 'serve'], [6, 'score']].map(([k, id]) => ({ name: 'guided-' + id, set: `${smashReset} A.tut.start(true); for (let i = 0; i < ${k}; i++) A.tut.skip();
      if (A.tut.cur().id !== '${id}') throw new Error('guided step is ' + A.tut.cur().id); window.__rn.step(90); return 'step ' + A.tut.stepNo();` })),
    { name: 'serve', set: `${smashMatch} const n = window.__rn.until(() => S().phase === 'toss', 900); if (n < 0) throw new Error('no toss'); window.__rn.step(12); return S().server + ' tosses';` },
    { name: 'contact', set: `${smashMatch} const n = window.__rn.until(() => S().log.some(e => e.type === 'hit' && e.who === 'H'), 1800); if (n < 0) throw new Error('Scout never hit'); window.__rn.step(2); return 'frame ' + n;` },
    { name: 'point', set: `${smashMatch} const n = window.__rn.until(() => S().phase === 'over', 3600); if (n < 0) throw new Error('no point ended'); const w = S().result.winner; window.__rn.step(10); return 'won by ' + w;` },
    { name: 'result', wait: 2600, set: `${smashMatch} const n = window.__rn.until(() => G.over, 20000, 100); if (n < 0) throw new Error('the match never ended'); window.__rn.step(30, 100); return G.match.points.join('-');` }
  ]
};
// Sixes builds a ground in a frame and on real-time timers, so a Sixes moment has a `start` (page code), then the tool waits for the
// ground with frames of zero time (the build runs, nothing moves), then `set` steps the frames
// every rig takes a random idle phase and blink when it is made, in the order its model arrives: one phase for all, so load order
// cannot change a frame
const rigsSame = `for (const R of window.__rigs || []) { R.ph = 0; R.blinkT = 2; }`;
const sixesStart = (o, more = '') => `window.__rn.seed(1); window.__scoutMenu.startGame(${JSON.stringify(o)}); ${rigsSame} ${more}`, sixesS = `const G = window.__G, M = window.__scoutMenu, S = () => G.S;`;
const FREE = { mode: 'free', venue: 'english', attack: ['quick'], tier: 'advanced', camera: 'behind' };
// the demo bot bats until a four or six (window.__rnBall keeps the ball number); play(n) replays the same innings and stops 45 frames
// after the hit of ball n (the ball runs to the rope, the read camera follows it, the ball card is not up yet)
const toBoundary = (stop, then) => `${sixesS} const play = stopBall => { for (let b = 0; b < 40; b++) {
    if (b === stopBall) { if (window.__rn.until(() => S().hit, 2400, 50) < 0) throw new Error('no hit on the replay'); window.__rn.step(45); return b; }
    if (window.__rn.until(() => S().phase === 'done', 2400, 50) < 0) throw new Error('stuck');
    if (stopBall == null && S().result && S().result.runs >= 4) return b; window.__rn.step(10, 50); window.__newBall(); } throw new Error('no four or six in 40 balls'); };
  const b = play(${stop}); ${then}`;
const SIXES = {
  page: '/sixes/prototype/index.html',
  ready: `window.__scoutMenu && window.__G && window.__G.S && window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady() && window.__scoutMenu.state.screen === 'title' && document.querySelector('[data-play]')`,
  moments: [
    { name: 'title', start: `window.__rn.seed(1); ${rigsSame} window.__sixesAttract(false); window.__sixesAttract(true);`, frames: 240, set: `return window.__G.S.phase + ', sim tick ' + window.__G.S.tick;` },
    ...[0, 2, 4].map(k => ({ name: 'guided-' + (k + 1), start: sixesStart({ mode: 'guided', venue: 'nets', attack: ['machine'], helper: 'Coach', tier: 'beginner' }, `const T = window.__firstMatch; T.start(true); for (let i = 0; i < ${k}; i++) T.skip();`),
      reset: `window.__sixesEnv.restart(window.__firstMatch.cur());`, frames: 100, set: `const T = window.__firstMatch; return 'step ' + T.stepNo() + ' ' + T.cur().id + ', sim tick ' + window.__G.S.tick;` })), // frames: stepped by the tool, only while the ground is ready
    { name: 'delivery', demo: true, start: sixesStart(FREE), set: `${sixesS} const n = window.__rn.until(() => S().phase === 'flight', 1200); if (n < 0) throw new Error('no release'); window.__rn.step(10); return 'frame ' + n;` },
    { name: 'contact', demo: true, start: sixesStart(FREE), set: `${sixesS} for (let b = 0; b < 8; b++) { if (window.__rn.until(() => S().hit || S().phase === 'done', 1800) < 0) throw new Error('stuck');
      if (S().hit) { window.__rn.step(3); return 'ball ' + (b + 1); } window.__rn.step(30); window.__newBall(); } throw new Error('no contact in 8 balls');` },
    { name: 'boundary', demo: true, start: sixesStart(FREE), set: toBoundary('null', `window.__rnBall = b; return b;`),
      again: { start: sixesStart(FREE), set: toBoundary('window.__rnBall', `return 'ball ' + (b + 1) + ' in the air to the rope';`) } },
    // the camera after a four or six: back on the batting view (d3f8b74: it stayed in the overhead read view)
    { name: 'after-boundary', demo: true, start: sixesStart(FREE), set: toBoundary('null', `const r = S().result.runs; window.__rn.step(240); return r + ' off ball ' + (b + 1) + ', 4 s after the dead ball';`) },
    // a ball that is left goes through to the keeper, and the keeper view shows the keeper and the slips (a3d3f6b: the grey ghost rabbit)
    { name: 'keeper-view', start: sixesStart(FREE), set: `${sixesS} for (let b = 0; b < 24; b++) { if (window.__rn.until(() => S().phase === 'done', 2400, 50) < 0) throw new Error('the ball never ended');
      const how = S().result && S().result.how || ''; if (!/BOWLED|LBW|CAUGHT|STUMPED|RUN OUT/i.test(how)) { window.__rn.step(30); return 'ball ' + (b + 1) + ' to the keeper, ' + (how || 'left'); } window.__rn.step(10, 50); window.__newBall(); }
      throw new Error('no ball went through to the keeper in 24');` },
    { name: 'result', wait: 2000, start: sixesStart({ mode: 'innings', venue: 'english', attack: ['quick'], tier: 'advanced' }),
      set: `${sixesS} for (let b = 0; b < 30 && M.state.screen === 'play'; b++) { window.__rn.until(() => G.S.phase === 'done' || M.state.screen !== 'play', 2400, 50); window.__rn.step(10, 50); if (window.__newBall) window.__newBall(); }
      if (M.state.screen !== 'result') throw new Error('no result screen: ' + M.state.screen); return G.runs + '/' + G.wkts;` }
  ]
};
// Scout Swing: a practice round of one hole for each moment, the day fixed. Scout's club showcase starts 2.6 s after the first tee on the
// real clock, so it is turned off for the frames. A shot is stepped from here one frame at a time until the game is in flight (or
// rolling), then a fixed number of frames: the swing before it and the flight are frame and clock driven, so that is the same tick each run
const SW_DAY = '2026-11-03', swReq = createRequire(import.meta.url);
const swPrac = id => `window.__rn.seed(1); if (V3.scout) V3.scout.beauty = () => {}; document.getElementById('fam').classList.add('hide'); V3.api.startRound('practice', null, [${JSON.stringify(id)}]);`; // the menu hides as ui.js round() does
const swTee = `document.getElementById('skip').click();`;
// a spot for the ball: on the given surface, about d m from the pin, searched round the line back to the tee
const swSpot = (surf, d) => `(() => { const H = V3.api.H(), c = H.cup, t = H.tee, a0 = Math.atan2(t[0] - c[0], t[1] - c[1]);
  for (let dd = ${d}; dd > 1; dd -= 1) for (const off of [0, .15, -.15, .3, -.3, .5, -.5, .8, -.8, 1.2, -1.2]) { const a = a0 + off, x = c[0] + Math.sin(a) * dd, y = c[1] + Math.cos(a) * dd;
    if (H.surf(x, y) === ${JSON.stringify(surf)}) { V3.api.teleport(x, y); return; } } throw new Error('no ${surf} spot'); })();`;
// the result: the day's three holes played by the game's solver (as golf-v3/test.js does), shown by the result screen (ui/ui.js SSUI.end)
const swRec = (() => { const RU = swReq(path.join(ROOT, 'golf-v3/rules.js')), SO = swReq(path.join(ROOT, 'golf-v3/solver.js')), R = RU.round(SW_DAY), log = [];
  for (const [k, id] of R.holes.entries()) SO.playHole(R, id, 'stock', 1, 3).log.forEach(({ plan, ...e }) => log.push({ tick: log.length, type: 'stroke', ...e, hole: k + 1 }));
  return RU.recordFrom(R, log); })();
const SWING = {
  day: SW_DAY + 'T12:00:00Z',
  // the hint and the shot feedback come and go on the real clock (2.6 s and 1.4-1.8 s), so a frame holds them or not by the machine's speed
  css: '#tip, #fb { visibility: hidden !important; }',
  page: `/golf-v3/index.html?fast&noloader&day=${SW_DAY}`,
  ready: `window.V3 && V3.api && document.body.dataset.ready === '1' && !document.getElementById('mms-load') && V3.mode === 'menu'`,
  moments: [
    { name: 'title', set: `window.__rn.seed(1); window.__rn.step(60); return V3.mode;` },
    // the intro flyby when it starts: on the green (golf-v3/surface.test.mjs check 3: t = 0.302 of the 5.5 s overview, ?fast is 4x)
    { name: 'flyby', start: swPrac('dogleg'), frames: 25, set: `return V3.mode + ', t ' + V3.t.toFixed(3);` },
    { name: 'tee', start: swPrac('dogleg'), reset: swTee, frames: 120, set: `return V3.mode + ' ' + V3.club;` },
    { name: 'flight', start: swPrac('dogleg'), reset: swTee + ` window.__rn.step(120); void V3.api.play(0, .9);`, until: `V3.mode === 'flight'`, after: 14, set: `return V3.mode + ' ' + V3.club;` },
    { name: 'approach', start: swPrac('dogleg'), reset: swTee + swSpot('fairway', 110), frames: 120, set: `return V3.mode + ' ' + V3.club;` },
    // the green read on the most contoured green (longwater: mean slope 8 percent)
    { name: 'green-read', start: swPrac('longwater'), reset: swTee + swSpot('green', 7), frames: 120, set: `return V3.mode;` },
    { name: 'putt', start: swPrac('longwater'), reset: swTee + swSpot('green', 7) + ` window.__rn.step(120); const H = V3.api.H(), d = Math.hypot(H.cup[0] - V3.st.ball[0], H.cup[1] - V3.st.ball[1]); void V3.api.play(0, Math.min(1, Math.sqrt(d * 1.12 / GolfRules.puttMax(d))));`,
      until: `V3.mode === 'rollputt'`, after: 45, set: `return V3.mode;` },
    // a holed ball: in the cup with the depth test on, no x-ray through the green (swing-fixes)
    { name: 'holed', start: swPrac('longwater'), reset: swTee + swSpot('green', 3) + ` window.__rn.step(120); V3.api.inCup(true);`, frames: 30, set: `return 'in the cup';` },
    // a Saltmarsh hole from above with its water in view (Estuary, the flyby start): no tree or bush in the water (swing-fixes)
    { name: 'saltmarsh', start: swPrac('sm8'), frames: 25, set: `return V3.mode + ', t ' + V3.t.toFixed(3);` },
    { name: 'result', wait: 600, set: `window.__rn.seed(1); window.__rn.step(60); const R = GolfRules.round(${JSON.stringify(SW_DAY)});
      SSUI.end({ rec: ${JSON.stringify(swRec)}, R, ghost: null, share: '', holes: R.holes.map(id => GolfHoles.hole(id)), daily: null, ranked: false }); return ${JSON.stringify(swRec.total + ' (' + swRec.toPar + ')')};` }
  ]
};
const GAMES = { smash: SMASH, sixes: SIXES, swing: SWING };

// ---------- run ----------
let fails = 0; const say = (ok, what, note = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? ' (' + note + ')' : ''}`); };
async function load(cdp, srv, game, size, demo) {
  const P = await openPage(cdp, SIZES[size]);
  await P.send('Page.addScriptToEvaluateOnNewDocument', { source: clock(GAMES[game].day) + `;try { localStorage.setItem('ss_help', 'seen'); localStorage.setItem('ss_tut_prompt', '1'); localStorage.setItem('ss.tut', '1'); localStorage.setItem('g3.guided', '1'); } catch (e) {}` });
  // nothing from the network: Smash asks Google Fonts for Inter, and the core ships Inter itself, so a frame never depends on the link
  P.inflight = 0; cdp.on('Network.requestWillBeSent', () => { P.inflight++; }, P.s); for (const ev of ['Network.loadingFinished', 'Network.loadingFailed']) cdp.on(ev, () => { P.inflight = Math.max(0, P.inflight - 1); }, P.s);
  cdp.on('Fetch.requestPaused', p => P.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {}), P.s);
  await P.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] }); // the game is served on http://127.0.0.1; every https request is outside
  await P.goto(srv.url + GAMES[game].page + (demo ? '?demo' : ''));
  // the clock stands still: frames of zero time while the models load, until the game is ready (the number of frames a load takes
  // depends on the machine's load, so they must not move any clock)
  const ready = demo ? 'window.__G && window.__G.S && window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady()' : GAMES[game].ready, t0 = Date.now();
  for (;;) { if (await P.ev(`!!(${ready})`).catch(() => false)) break; if (Date.now() - t0 > 120000) throw new Error(`${game} ${size} did not load: ${P.net.slice(0, 2).join(' ')}`); await P.ev('window.__rn.step(1, 0)').catch(() => {}); await sleep(25); }
  await P.ev('document.fonts.ready.then(() => true)');
  if (GAMES[game].css) await P.ev(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(GAMES[game].css)}; document.head.appendChild(s); return true; })()`);
  // ?demo: stop the interval that bowls the next ball on the real clock (main.js), so only the tool's frames move the innings on
  if (demo) { const n = await P.ev(`window.__rnIntervals.filter(t => /newBall/.test(t.src)).map(t => (clearInterval(t.id), t.id)).length`); if (!n) throw new Error('the ?demo next-ball interval was not found'); }
  return P;
}
// still: frames of zero time until three screenshots in a row are the same. Anything that arrives late (a texture, the sky, a model,
// a card that places itself from the layout) shows up as a change, so the moment starts, and the shot is taken, only when it is in
// (the checks use quarter-size screenshots, which are quick; the shot itself is full size)
async function still(P) {
  const { width, height } = P.prof; let last = null, same = 0;
  for (let i = 0; i < 60 && same < 2; i++) { await P.ev('window.__rn.step(1, 0)'); await P.ev('window.__rn.paint()');
    const { data } = await P.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 0.25 } });
    same = data === last ? same + 1 : 0; last = data; if (!same) await sleep(100); }
  return (await P.send('Page.captureScreenshot', { format: 'png' })).data;
}
async function shoot(P, m) {
  if (m.again) { await shoot0(P, m); m = m.again; } // a first pass finds the ball, the second plays to it from a fresh start
  return shoot0(P, m, true);
}
async function shoot0(P, m, last) {
  if (m.start) { await P.ev(`(() => { ${m.start} })()`); const t0 = Date.now(); while (!await P.ev('!window.__sceneReady || !!window.__sceneReady()').catch(() => false)) { if (Date.now() - t0 > 60000) throw new Error('the ground never came up'); await P.ev('window.__rn.step(1, 0)'); await sleep(50); } } // frames of zero time: the build runs in a frame, and nothing moves
  // no request in flight for 0.4 s (frames of zero time meanwhile, as a lazy model is asked for in a frame): a model that lands
  // later would change the frame
  for (let quiet = 0, t0 = Date.now(); quiet < 4 && Date.now() - t0 < 30000; ) { await P.ev('window.__rn.step(1, 0)'); await sleep(100); quiet = P.inflight ? 0 : quiet + 1; }
  await P.ev(rigsSame); // again: a rig whose model arrived while the ground was built
  await still(P);
  // frames: n frames of the game, stepped from here. Sixes holds the sim while it builds or warms a ground (__sceneReady false: a model
  // that arrives late makes it warm again); a hold inside one synchronous loop could never end, so the sim moved a different number of
  // frames from run to run. Here a frame is stepped only while the ground is ready, and a hold waits on the real clock with frames of
  // zero time, so the moment always ends n game frames in
  // the frame-time remainder: Sixes eases it toward half a sim tick on every frame it does not hold (main.js, steady steps), zero-time
  // frames too, so it depended on how many zero-time frames the waits above drew (more on a busy machine) and the pre-roll ended a frame
  // early or late. 120 zero-time frames in one go bring it to the same value every run (0.8^120 is about 2e-12)
  // reset: the ball of the moment starts again here, after every wait. During the bowler's pre-roll Sixes takes that eased remainder
  // off the pre-roll on every frame, zero-time frames too, so the waits (longer on a busy machine) ate a varying part of it and the
  // ball came a frame early or late. A ball started after the waits has always seen the same frames
  if (m.reset) await P.ev(`(() => { ${m.reset} })()`);
  if (m.frames) await P.ev('window.__rn.step(120, 0)');
  let holds = 0;
  for (let i = 0; i < (m.frames || 0); ) { if (await P.ev('!window.__sceneReady || window.__sceneReady()')) { await P.ev('window.__rn.step(1)'); i++; } else { holds++; await P.ev('window.__rn.step(1, 0)'); await sleep(50); } }
  // until: frames one at a time until a state is reached (a shot in flight), then a fixed number more
  if (m.until) { let n = 0; while (!await P.ev(`!!(${m.until})`)) { if (++n > 900) throw new Error('never reached: ' + m.until); await P.ev('window.__rn.step(1)'); } await P.ev(`window.__rn.step(${m.after || 0})`); }
  const note = await P.ev(`(() => { ${m.set} })()`, 180000);
  if (holds) console.log(`      ${m.name}: the ground held ${holds} times while its frames were stepped`);
  if (!last) return null;
  // the game's own timers (a result card opens after a delay) run on the real clock; then the frame must hold still
  if (m.wait) await sleep(m.wait);
  const data = await still(P);
  return { note, png: Buffer.from(data, 'base64') };
}

// one Chrome for each moment (a long run on a busy machine wore Chrome out), and one more go when that Chrome ends under the moment
async function capture(srv, game, size, m) {
  for (let go = 1; ; go++) {
    let lost = null, onLost; const gone = new Promise((_, rej) => { onLost = why => { lost = why; rej(new Error('Chrome ended: ' + why)); }; }); gone.catch(() => {});
    let L; try { L = await launch({ onLost }); } catch (e) { if (go > 1) throw e; console.log(`      Chrome did not start for ${game} ${size} ${m.name}: once more`); continue; }
    const { cdp, kill } = L; let P = null;
    try { const shot = await Promise.race([(async () => { P = await load(cdp, srv, game, size, m.demo); const s = await shoot(P, m); return { ...s, errors: P.errors }; })(), gone]); return shot; }
    catch (e) { if (!lost || go > 1) throw e; console.log(`      Chrome ended under ${game} ${size} ${m.name} (${lost}): once more`); }
    finally { cdp.close(); kill(); }
  }
}
await heavyLock(UPDATE ? 'baselines:update' : 'baselines'); // one heavy job at a time on this machine (another session's load moved frames)
const srv = await serve(ROOT);
process.on('SIGINT', () => { srv.close(); process.exit(130); });
fs.mkdirSync(OUT, { recursive: true }); if (UPDATE) fs.mkdirSync(BASE, { recursive: true });
try {
  for (const game of Object.keys(GAMES)) { if (GAME && GAME !== game) continue;
    for (const size of Object.keys(SIZES)) { if (ONLY && ONLY !== size) continue;
      // a fresh page for each moment, so a frame depends only on its own steps (and --moment gives the same frame as a full run)
      for (const m of GAMES[game].moments) { if (MOMENTS && !MOMENTS.includes(m.name)) continue; const name = `${game}-${size}-${m.name}`, file = path.join(BASE, name + '.png');
        let shot; try { shot = await capture(srv, game, size, m); } catch (e) { say(false, name, e.message); continue; }
        const errs = shot.errors.filter(e => !/\/api\/v1|favicon|ERR_BLOCKED_BY_CLIENT|fonts\.googleapis/.test(e)); if (errs.length) say(false, `${name}: no console errors`, errs.slice(0, 3).join(' | '));
        const img = SIZES[size].half ? half(decode(shot.png)) : decode(shot.png), png = SIZES[size].half ? encode(img) : shot.png;
        fs.writeFileSync(path.join(OUT, name + '.png'), png);
        if (UPDATE) { fs.writeFileSync(file, png); say(true, name, `baseline written; ${shot.note}`); continue; }
        if (!fs.existsSync(file)) { say(false, name, 'no baseline: run with --update'); continue; }
        const r = compare(decode(fs.readFileSync(file)), img, SIZES[size].half ? { cluster: 40 } : {}); // a patch of 160 px at full size is 40 at half
        if (!r.same && r.diff) fs.writeFileSync(path.join(OUT, name + '.diff.png'), encode(r.diff));
        say(r.same, name, `${(r.ratio * 100).toFixed(2)}% changed, largest patch ${r.cluster} px${r.cluster ? ' at ' + r.at.join(',') : ''}${r.why ? ', ' + r.why : ''}; ${shot.note}${r.same ? '' : '; diff in ' + path.join(OUT, name + '.diff.png')}`); } } }
} finally { srv.close(); }
console.log(`\n${fails ? fails + ' failed' : 'all passed'}; frames in ${OUT}`); process.exit(fails ? 1 : 0);
