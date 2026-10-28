// Scout Smash mechanics bench, part 3: input and timing (MECHANICS.md section "Smash input and timing").
// node tools/mechanics/smash/timing.js [--json out.json] [--quick]
const fs = require('fs'), path = require('path');
const L = require('./lib.js');
const { C, Sim, HZ, avg, sd, pct, r0, r1, r2, playPoint } = L;
const quick = process.argv.includes('--quick');
const out = {};
const GUIDES = Object.keys(C.guides);

// ---- 1. the timing window, from the config by the sim's own formula (sim.js tryHit), per helper, stroke and footwork ----
const win = (g, stroke, fwd) => { const G = C.guides[g], sp = m => 1 + (m - 1) * G.strokeSpread, F = C.foot;
  return C.hit.window * G.window * sp(C.strokes.window[stroke] || 1) * sp(fwd === 'in' ? F.inWindow : fwd === 'back' ? F.backWindow : 1); };
out.windowMs = {};
for (const g of GUIDES) { out.windowMs[g] = {}; for (const st of Object.keys(C.strokes.window)) out.windowMs[g][st] = r0(win(g, st) * 1000); out.windowMs[g]['drive W'] = r0(win(g, 'drive', 'in') * 1000); out.windowMs[g]['drive S'] = r0(win(g, 'drive', 'back') * 1000); }
out.serveWindowMs = {};
for (const g of GUIDES) { const G = C.guides[g]; out.serveWindowMs[g] = {}; for (const k of ['flat', 'slice', 'kick', 'none']) { const fw = (C.serve.foot[k] || {}).window || 1; out.serveWindowMs[g][k] = r0(C.serve.window * G.window * (1 + (fw - 1) * G.strokeSpread) * 1000); } }

// ---- 2. measured on real sim balls: a timing offset sweep with the ball machine. For each offset: hit at all, and landed in ----
// The bot swings exactly errMs late (negative = early) on every ball; the drill decides in or out. This is the window a player feels.
const SWEEP = quick ? [-150, -100, -60, -30, 0, 30, 60, 100, 150] : Array.from({ length: 31 }, (_, i) => -150 + i * 10);
const STROKES = { drive: { drill: 'rally' }, flat: { drill: 'rally', kind: 'flat' }, slice: { drill: 'rally', kind: 'slice' }, volley: { drill: 'net' }, lob: { drill: 'rally', kind: 'lob' } };
const NF = quick ? 6 : 14;
out.sweep = {};
for (const g of quick ? ['intermediate', 'elite'] : GUIDES) {
  out.sweep[g] = {};
  for (const [st, o] of Object.entries(STROKES)) {
    const row = {}, lat = {};
    for (const e of SWEEP) {
      let hit = 0, inn = 0;
      for (let i = 0; i < NF; i++) {
        const { S, shots } = playPoint({ seed: 900 + i, opp: 'machine', surface: 'hard', drill: o.drill, guides: g, driver: L.fixedBot({ errMs: e, kind: o.kind }) }, null);
        const hh = shots.find(x => x.who === 'H'); if (hh && hh.landX != null) (lat[e] = lat[e] || []).push(hh.landX);
        const h = shots.find(x => x.who === 'H'); if (h) hit++;
        if (h && S.result && /good|in, but/.test(S.result.how)) inn++;
      }
      row[e] = [r2(hit / NF), r2(inn / NF)];
    }
    // the edges: the widest early and late offsets that still hit, and that still land in on at least half the balls
    const edge = (k, thr) => { const ok = SWEEP.filter(e => row[e][k] >= thr); return ok.length ? [Math.min(...ok), Math.max(...ok)] : null; };
    const lx = e => lat[e] && lat[e].length ? avg(lat[e]) : null, l0 = lx(0), lp = lx(30);
    out.sweep[g][st] = { hit: edge(0, 0.5), in: edge(1, 0.5), mPer10ms: l0 != null && lp != null ? r2((lp - l0) / 3) : null, row };
  }
}

// ---- 3. what the player is shown: the ring (game.js drawGuides), the tutorial ghost, the feedback line ----
{
  const src = fs.readFileSync(path.join(L.ROOT, 'smash/game.js'), 'utf8'), tut = fs.readFileSync(path.join(L.ROOT, 'smash/tutorial.js'), 'utf8'), sim = fs.readFileSync(path.join(L.ROOT, 'smash/sim.js'), 'utf8');
  const near = +(/near = Math\.abs\(ticksLeft\) <= (\d+)/.exec(src) || [])[1], ghost = +(/tl <= (\d+)/.exec(tut) || [])[1], perfect = +(/Math\.abs\(err\) <= ([\d.]+) \? 'PERFECT'/.exec(sim) || [])[1];
  out.shown = { ringGreenMs: r0(near / HZ * 1000), ringDashedAfterMs: r0(near / HZ * 1000), ghostLetGoMs: r0(ghost / HZ * 1000), perfectMs: r0(perfect * 1000),
    ringUsesPower: /currentPower\(\)/.test(src), ringCentredOnPlan: /H\.plan\.tick - Math\.round\(Sim\.swingDur\(S, H, power\)/.test(src) };
}

// ---- 4. frame rate: the game loop (game.js frame) applies every queued input before the first tick of the next frame's batch, so an input
// lands on the sim tick of the previous frame boundary: early by U(0, frame). Model it with a human at a given noise, and the fix
// (stamp each input with its event time and apply it at that tick, less a fixed display allowance) ----
{
  const rand = Sim.rng(3), gauss = () => Sim.gauss(rand), N = 40000;
  out.frameRate = {};
  for (const fps of [120, 60, 45, 30]) {
    const fr = 1 / fps, cur = [], fix = [];
    for (let i = 0; i < N; i++) {
      const tEv = 0.5 + gauss() * 0.025;                         // the release, around the ideal moment 0.5 s, human noise 25 ms
      const phase = rand() * fr, kPrev = Math.floor((tEv - phase) / fr) * fr + phase; // the frame boundary before the event (vsync phase random)
      cur.push((Math.floor(kPrev * HZ) / HZ - 0.5) * 1000);       // current: the tick at the previous frame boundary
      const want = Math.max(kPrev, tEv - 0.012);                  // fix: the event's own tick less 12 ms, never before the batch start
      fix.push((Math.round(want * HZ) / HZ - 0.5) * 1000);
    }
    out.frameRate[fps] = { now: { meanMs: r1(avg(cur)), sdMs: r1(sd(cur)), addedSdMs: r1(Math.sqrt(Math.max(0, sd(cur) ** 2 - 25 ** 2))) },
      fix: { meanMs: r1(avg(fix)), sdMs: r1(sd(fix)), addedSdMs: r1(Math.sqrt(Math.max(0, sd(fix) ** 2 - 25 ** 2))) }, greenFrames: r1(0.05 * fps) };
  }
}

// ---- 5. the touch swipe at different frame rates: pointermove comes once per frame, so the whip detector sees fewer points.
// dragShape is lifted from game.js as it is and fed the same finger path sampled at 60, 45 and 30 fps ----
{
  const src = fs.readFileSync(path.join(L.ROOT, 'smash/game.js'), 'utf8'), i0 = src.indexOf('function dragShape(');
  let d = 0, i = src.indexOf('{', i0); for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && --d === 0) break; }
  const dragShape = new Function('innerWidth', 'innerHeight', 'return (' + src.slice(i0, i + 1) + ')')(390, 844);
  // finger paths in px over time (phone 390x844): t in s -> [x, y]
  const paths = {
    'steady swipe up (topspin)': t => [t * 60, -t * 600],
    'whip at the end (heavy topspin)': t => [t * 40, -(t < 0.2 ? t * 400 : 80 + (t - 0.2) * 1600)],
    'stop before release (flat)': t => [t * 50, -Math.min(t, 0.18) * 900],
    'hook down at the end (slice)': t => [t * 50, -(t < 0.22 ? t * 900 : 198 - (t - 0.22) * 500)],
    'short hook (drop)': t => [t * 20, -(t < 0.12 ? t * 450 : 54 - (t - 0.12) * 350)],
    'pull back (lob)': t => [t * 30, t * 500]
  };
  const dur = { 'steady swipe up (topspin)': 0.3, 'whip at the end (heavy topspin)': 0.28, 'stop before release (flat)': 0.3, 'hook down at the end (slice)': 0.3, 'short hook (drop)': 0.2, 'pull back (lob)': 0.25 };
  out.swipe = {};
  for (const [name, f] of Object.entries(paths)) {
    out.swipe[name] = {};
    for (const fps of [120, 60, 45, 30]) {
      const res = {};
      for (let ph = 0; ph < 8; ph++) { // 8 frame phases
        const pts = []; const T = dur[name], t0 = ph / 8 / fps;
        for (let t = t0; t <= T + 1e-9; t += 1 / fps) { const [x, y] = f(t); pts.push([1000 + t * 1000, 200 + x, 600 + y]); }
        const last = f(T); if (pts[pts.length - 1][0] < 1000 + T * 1000 - 1) pts.push([1000 + T * 1000, 200 + last[0], 600 + last[1]]); // the release point (pointerup position)
        const D = { x0: pts[0][1], y0: pts[0][2], x: pts[pts.length - 1][1], y: pts[pts.length - 1][2], pts }, sh = dragShape(D, false, false);
        const key = sh.kind + (sh.kind === 'drive' ? ' ' + r2(sh.spin) : ''); res[key] = (res[key] || 0) + 1;
      }
      out.swipe[name][fps] = res;
    }
  }
}

const jsonAt = process.argv.indexOf('--json');
if (jsonAt > 0) fs.writeFileSync(process.argv[jsonAt + 1], JSON.stringify(out, null, 1));
else console.log(JSON.stringify(out, null, 1));
