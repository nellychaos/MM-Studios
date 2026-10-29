// Scout Sixes placement rules (REGRESSION-AUDIT.md): the field, the umpires and the non-striker, the bowler's run-up, the camera, the
// cast's clips and colours, and the first match's card clear of the bowler. The Grok build's facts are in placement.grok.json (made by
// sixes/tools/grok_placement_golden.cjs from 492edc5). `node placement.test.mjs` (exit 1 on a failure)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { projector, corridor, bowlerBox, overlaps, cardSpot } from './src/ui/placement.js';
const require = createRequire(import.meta.url), C0 = require('./config.js'), Sim = require('./sim.js');
const GROK = JSON.parse(readFileSync(new URL('./placement.grok.json', import.meta.url), 'utf8')), src = f => readFileSync(new URL(f, import.meta.url), 'utf8');
let fails = 0; const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); fails++; } else if (process.env.VERBOSE) console.log('PASS ' + m); };
const r3 = v => Math.round(v * 1000) / 1000;
// a top-level block of a source file, by bracket matching from its first line
function block(s, start, o = '{', c = '}') { const i = s.indexOf(start); if (i < 0) throw new Error('no ' + start); let d = 0, j = s.indexOf(o, i); for (; j < s.length; j++) { if (s[j] === o) d++; else if (s[j] === c && --d === 0) break; } return s.slice(i, j + 1); }

// 1. the field: every Grok ground, bowler and over gives the Grok build's layout (names, spots, kinds, the keeper up or back) at the
// Grok rope (60 m); since 2026-10-23 each ground has its own rope and the deep spots move with it (checked below: inside the rope)
let n = 0; for (const [key, want] of Object.entries(GROK.field)) { const [venue, b, over] = key.split('/'); const C = JSON.parse(JSON.stringify(Sim.applyVenue(C0, venue))); C.fieldOver = +over; C.boundaryR = 60;
  const got = Sim.fieldLayout(C, b).map(f => [f.n, r3(f.x), r3(f.y), f.kind, !!f.up]); ok(JSON.stringify(got) === JSON.stringify(want), `field ${key} is the Grok layout`); n++; }
ok(n === 54, `54 Grok field layouts checked (${n})`);
// the new bowlers and grounds: legal fields (Law 28.4 and 28.5, the T20 circle, no overlaps), every deep fielder inside the ground's rope
const officials = C => [{ n: 'square-leg umpire', x: -17.5, y: C.stumpsY - 0.8 }, { n: 'non-striker', x: -2.05, y: -C.stumpsY + 1.15 }, { n: "bowler's-end umpire", x: -0.55, y: -C.stumpsY - 3 }];
for (const venue of ['english', 'subcontinent', 'aussie', 'village', 'bridgetown', 'wellington', 'capetown', 'dharamsala']) for (const b of Object.keys(C0.bowlers)) { const C = Sim.applyVenue(C0, venue), L = Sim.fieldLayout(C, b), r = Sim.fieldCheck(C, L, officials(C));
  ok(r.ok, `field ${venue}/${b} is legal${r.ok ? '' : ': ' + r.errs.join('; ')}`); ok(L.every(f => Math.hypot(f.x, f.y) <= C.boundaryR - 3), `field ${venue}/${b}: everyone inside the ${C.boundaryR} m rope`); }

// 2. the umpires and the non-striker: the Grok spots (cast.js basePos)
const basePos = new Function('return ' + block(src('./src/cast.js'), 'function basePos(C)'))();
for (const v of Object.keys(GROK.spots)) { const B = basePos(Sim.applyVenue(C0, v)); for (const [k, p] of Object.entries(GROK.spots[v])) ok(r3(B[k].x) === p[0] && r3(B[k].y) === p[1], `${v} ${k} at ${p} (now ${r3(B[k].x)},${r3(B[k].y)})`); }

// 3. the bowler: the Grok run-up, release and follow-through timeline (bowler.js bowlerFrame; the pose helpers stubbed)
const stubP = o => Object.assign({ upperArmR: [0, 0, 0] }, JSON.parse(JSON.stringify(o || {}))), mixS = (a, b) => stubP(Object.assign({}, a, b));
const bsrc = src('./src/bowler.js'), bowlerFrame = new Function('makePose', 'mixPose', 'locoPose', 'THREE', bsrc.replace(/^import .*$/mg, '').replace(/^export /mg, '') + '\nreturn bowlerFrame;')(stubP, mixS, () => stubP({}), {});
for (const k of ['pace', 'spin']) for (const [tr, along, veer, lift, inHand, phase] of GROK.bowler[k]) { const f = bowlerFrame(k, tr);
  ok(r3(f.along) === along && r3(f.veer) === veer && r3(f.lift) === lift && f.ballInHand === inHand && f.phase === phase, `bowler ${k} at ${tr} s: ${phase}, along ${along}, veer ${veer}`); }
ok(/baseX = 0\.85/.test(bsrc), 'bowler runs in at x 0.85 (off side, right-arm over)');
ok(/const baseY = C\.releaseY - 0\.55 \+ \(f\.rig \? 0\.39 : 0\)/.test(bsrc), 'bowler stands 0.39 m nearer on the rig (intentional: the leap releases ahead of the body)');
ok(/rigBall\.visible = !!fr\.ballInHand && tr < 0/.test(bsrc), 'bowler shows the ball in the paw until the release');

// 4. the camera: the Grok presets and target rule, and the bowler in frame at the release in every preset and screen shape
const main = src('./main.js'), PRESETS = new Function('const url = new URLSearchParams(""); ' + block(main, 'const PRESETS = [', '[', ']') + '; return PRESETS;')();
ok(JSON.stringify(PRESETS) === JSON.stringify(GROK.presets), 'camera presets are the Grok presets');
ok(block(main, 'function targetCam()').replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ') === GROK.targetCam, 'camera target rule is the Grok rule (portrait pulls back, the hit pulls out)');
const camAt = (p, W, H) => (W < H && !p.top ? { eye: [p.eye[0], p.eye[1] + (p.id === 'side' ? -4 : 9), p.eye[2] + 3.5], tgt: p.tgt.slice(), fov: p.fov + 6 } : p); // targetCam before the hit
const SIZES = [[1280, 720], [390, 844], [844, 390], [768, 1024]], C = C0;
const inFrame = (bb, W, H) => !!bb && bb.x0 >= 0 && bb.x1 <= W && bb.y0 >= 0 && bb.y1 <= H;
// The Grok framing: behind, high and top show the whole bowler at the release; broadcast shows the paw at the release (the body runs in
// from the camera side and is cut at the bottom); side (square leg) frames the batter and has no bowler rule (the bowler is in, at or off the left edge, by the screen shape)
for (const p of PRESETS) for (const [W, H] of SIZES) { const P = projector(camAt(p, W, H), W, H), bb = bowlerBox(P, C), cor = corridor(P, C, W, H), paw = P(0.6, C.releaseY, 2.2);
  if (['behind', 'high', 'top'].includes(p.id)) ok(inFrame(bb, W, H), `${p.id} ${W}x${H}: the bowler is in frame at the release`);
  if (p.id === 'broadcast') ok(paw && paw[0] >= 0 && paw[0] <= W && paw[1] >= 0 && paw[1] <= H, `broadcast ${W}x${H}: the release paw is in frame`);
  const cx = paw ? paw[0] : -1, cy = paw ? paw[1] : -1; if (p.id !== 'side') ok(cor.some(c => cx >= c.x0 && cx <= c.x1 && cy >= c.y0 && cy <= c.y1), `${p.id} ${W}x${H}: the corridor covers the release paw`);
  // 5. the first match's card: a spot clear of the corridor and the bowler, or none (then it waits for the end of the ball)
  const safe = { t: 0, b: 0, l: 0, r: 0 }, hud = { x0: 6, y0: 6, x1: 360, y1: 64 }, pad = { x0: 0, y0: H - 200, x1: 184, y1: H }, btn = { x0: W - 130, y0: H - 70, x1: W - 6, y1: H - 22 };
  for (const text of [true, false]) { const measure = w => (text ? 120 + Math.ceil(5200 / w) * 4 : 96); // the card's height grows as it narrows; without its text about 96 px
    const s = cardSpot({ W, H, safe, prot: cor.concat([hud, pad, btn]), measure }), r = s && { x0: s.left, y0: s.top, x1: s.left + s.width, y1: s.top + measure(s.width) };
    ok(!r || (!overlaps(r, bb) && !cor.some(c => overlaps(r, c)) && !overlaps(r, hud) && !overlaps(r, pad) && !overlaps(r, btn) && r.y1 <= H && r.x1 <= W), `${p.id} ${W}x${H}: the ${text ? 'full' : 'short'} card is clear of the bowler, the corridor and the controls`); }
}
// the card goes compact, then waits, during the delivery (src/ui/firstmatch.js)
const fm = src('./src/ui/firstmatch.js');
ok(/const delivery = !!\(S && !S\.hit && S\.phase !== 'done'\)/.test(fm) && /if \(!spot && !delivery\)/.test(fm) && /c\.show\(!!spot\)/.test(fm), 'first match: during the delivery the card shows only in a clear spot');
ok(!/c\.place\(e\.cardTop\(\), 8/.test(fm), 'first match: the card no longer sits at the top over the run-up');

// 6. the cast: the clip for each action (fielders.js CAST_CLIP) and the Grok colours (rig.js FUR)
const CLIP = new Function('return ' + block(src('./src/fielders.js'), 'const CAST_CLIP = {').replace(/^const CAST_CLIP = /, ''))(), pick = (k, R, p) => { let m = CLIP[k]; if (typeof m === 'function') m = m(R || {}, p || {}); return Array.isArray(m) ? m[0] : m; };
ok(pick('keeper', {}, { _up: false }) === 'keeper_crouch' && pick('keeper', {}, { _up: true }) === 'keeper_up', 'keeper stance: keeper_crouch standing back, keeper_up up to the stumps');
ok(pick('keeper', {}, { _t: 0.1 }) === 'keeper_take', 'keeper takes a missed ball with keeper_take');
ok(pick('stand', { kind: 'umpire' }) === 'ump_stand' && ['four', 'six', 'wide', 'out'].every(s => pick('signal_' + s) === 'signal_' + s), 'umpire: stand and the four signals');
ok(pick('dive', {}, { _side: 1 }) === 'dive_L' && pick('dive', {}, { _side: -1 }) === 'dive_R' && pick('diveCatch', {}, { _side: -1 }) === 'dive_catch_R', 'fielders dive to the side the sim picks');
ok(['ready', 'pickup', 'catch', 'runCatch', 'highCatch', 'boundaryCatch', 'slide', 'slideMiss', 'fumble', 'drop', 'celebrate', 'dejected', 'groan'].every(k => pick(k) && pick(k) !== 'idle'), 'every fielding action has its own clip');
ok(/pose\._up = !!F\.up/.test(src('./src/fielders.js')), 'the keeper stance follows the sim (F.up)');
const FUR = new Function('return ' + block(src('./src/rig.js'), 'export const FUR = {').replace(/^export const FUR = /, ''))();
ok(FUR.fielder[0] === '#f7f4ef' && FUR.keeper[0] === '#f7f4ef' && FUR.bowler[0] === '#f7f4ef', 'the fielding side are white rabbits (Grok TOK.white)');
ok(FUR.umpire[0] === '#bfb3a7', 'the umpires are oat-grey (Grok TOK.oat)'); ok(!FUR.partner, 'the non-striker keeps Scout\'s orange fur');
ok(/keeperGloves\(f\.rig\)/.test(src('./src/fielders.js')) && /umpireDress\(f\.rig\)/.test(src('./src/cast.js')), 'the keeper\'s gloves and the umpire\'s coat are on the rig');

// 7. no line comment swallows code (40eb30e lost G.attack, G.helper, G.dailyCur and G.ranked this way). The Grok build's own case is listed.
const KNOWN = []; // the Grok build's two cases (main.js drawTell, sim.js dead bat) are fixed (Nelson 2026-10-23)
for (const f of ['main.js', 'sim.js', 'config.js', 'replay.js', 'qa_core.js', 'test.js', 'progress.test.mjs', 'placement.test.mjs', ...['app3d', 'fielders', 'bowler', 'cast', 'rig', 'dress', 'progress', 'cast3d', 'audio'].map(x => `src/${x}.js`), ...['menu', 'firstmatch', 'hud', 'stats', 'placement', 'tutorial', 'nets', 'card'].map(x => `src/ui/${x}.js`)]) {
  src('./' + f).split('\n').forEach((line, i) => { let q = null, esc = false;
    for (let j = 0; j < line.length - 1; j++) { const c = line[j]; if (esc) { esc = false; continue; } if (c === '\\') { esc = true; continue; } if (q) { if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; } if (c === '/' && line[j + 1] === '*') { const e = line.indexOf('*/', j + 2); if (e < 0) break; j = e + 1; continue; }
      if (c === '/' && line[j + 1] === '/') { if (line[j - 1] === ':') break; const tail = line.slice(j + 2);
        if (/\b[A-Za-z_$][\w$]*(\.[\w$]+)+\s*(=|\+=|-=)\s*[^=\s]/.test(tail) && !KNOWN.some(k => tail.includes(k))) ok(false, `${f}:${i + 1}: a line comment swallows code: ${tail.trim().slice(0, 90)}`);
        break; } } }); }

console.log(fails ? `PLACEMENT ${fails} FAILED` : 'PLACEMENT ALL PASS'); process.exitCode = fails ? 1 : 0;
