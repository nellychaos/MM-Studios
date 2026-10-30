// Batting lab analysis (BATTING.md, phase 1): the gaps in the time line of each flick, from tools/batting/lab.mjs's JSON.
// Times are page milliseconds. A sim tick's wall time is read from the frames before the contact (the sim runs at 1x there unless the
// bowled slow motion is on; those balls are counted apart). Per ball:
//   onset      the finger starts to move (the bot's flick, a minimum-jerk stroke)
//   reg        the frame whose pointermove made the game register the flick (shotinput.js reactFlick: 450 px/s over 32 ms)
//   simStart   the sim's swing start (the tick the swing was applied, less its back-dating, sim.js swingStart)
//   hit        the sim's contact tick (the ball crosses the contact plane with the swing on)
//   shown      the first frame that shows the stroke clip (app3d.js updateBatter, sw set)
//   moves      the first frame the drawn bat's sweet spot moves faster than 2.5 m/s after the swing (the visible downswing)
//   drawn      the first frame the stroke clip is at or past its contact frame (contact_time)
//   turns      the first frame the drawn ball moves more than 25 degrees off its incoming line (the ball changes direction on screen)
// node tools/batting/analyse.mjs [lab.json ...] [--md]
import fs from 'node:fs';

const files = process.argv.slice(2).filter(a => !a.startsWith('--')), md = process.argv.includes('--md');
const recs = files.flatMap(f => JSON.parse(fs.readFileSync(f, 'utf8')).recs);
const q = (a, p) => { const s = a.filter(v => v != null && isFinite(v)).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const r0 = x => (x == null ? '-' : Math.round(x)), pc = (a, f) => (a.length ? Math.round(100 * a.filter(f).length / a.length) + '%' : '-');
const v3 = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = v => Math.hypot(v[0], v[1], v[2]);

function ball(r) {
  const R = r.rows, hz = r.hz, pre = R.filter(x => x[6] == null && x[3] >= 0.99 && x[2] === 'flight');
  const offs = pre.map(x => x[0] - x[1] / hz * 1000), off = q(offs, 0.5), wall = t => off + t / hz * 1000;
  const slow = R.some(x => x[6] == null && x[3] < 0.99 && x[2] === 'flight'), o = { bowler: r.bowler, helper: r.helper, fps: r.fps, cell: r.cell, gram: r.sw && r.sw.gram, contact: r.contact, shot: r.shot, errMs: r.timingErrMs, slow, plan: r.plan };
  o.onset = r.onset; o.reg = r.reg; o.read = r.readAt;
  if (r.sw) { o.simStart = wall(r.sw.tick - r.sw.back); o.applied = wall(r.sw.tick); o.back = r.sw.back / hz * 1000; }
  const iS = R.findIndex(x => x[4] != null); o.shown = iS >= 0 ? R[iS][0] : null; if (o.reg == null && o.shown != null) o.reg = o.shown; // the flick read on the frame of its lift: the frame the swing shows
  if (r.hit != null) { o.hitW = wall(r.hit); const iH = R.findIndex(x => x[6] != null); o.hitF = iH >= 0 ? R[iH][0] : null;
    // the drawn ball's incoming direction (the last two frames before the hit frame), then the first frame it moves off that line
    const bIn = iH >= 2 ? v3(R[iH - 2][11], R[iH - 1][11]) : null;
    for (let i = Math.max(1, iH); bIn && i < R.length; i++) { const d = v3(R[i - 1][11], R[i][11]), L = len(d); if (L < 0.01) continue;
      const cos = (d[0] * bIn[0] + d[1] * bIn[1] + d[2] * bIn[2]) / (L * len(bIn)); if (cos < Math.cos(25 * Math.PI / 180)) { o.turns = R[i][0]; break; } }
    if (iH >= 0 && R[iH][10]) o.gapAtHit = len(v3(R[iH][10], R[iH][11])); }
  for (let i = Math.max(1, iS); iS >= 0 && i < R.length; i++) { const a = R[i - 1], b = R[i]; if (!a[10] || !b[10]) continue; const sp = len(v3(a[10], b[10])) / ((b[0] - a[0]) / 1000); if (sp > 2.5) { o.moves = b[0]; break; } }
  const iD = R.findIndex(x => x[4] != null && x[8] != null && x[9] != null && x[8] >= x[9] - 2e-4); o.drawn = iD >= 0 ? R[iD][0] : null;
  // the moment the clip passes its contact frame, between the two frames that straddle it (no frame rounding)
  if (iD > 0 && R[iD - 1][4] != null && R[iD - 1][8] != null && R[iD][8] > R[iD - 1][8]) { const a = R[iD - 1], b = R[iD]; o.drawnT = a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (b[9] - a[8]) / (b[8] - a[8]))); } else o.drawnT = o.drawn; if (iD >= 0 && R[iD][10]) o.gapAtDrawn = len(v3(R[iD][10], R[iD][11]));
  return o;
}
const B = recs.map(ball), frame = fps => 1000 / fps;
// v32 batting: the drawn sweet spot against the sim's, on every frame of the swing (row[12], when the build has the sim's bat)
const simGap = [], simGapHit = []; for (const r of recs) { const iH = r.rows.findIndex(x => x[6] != null); r.rows.forEach((x, i) => { if (x[4] != null && x[10] && x[12] && (iH < 0 || i <= iH + 2)) { /* the swing up to two frames after the contact (then the running clips take over) */ const g = len(v3(x[10], x[12])); simGap.push(g); if (i === iH) simGapHit.push(g); } }); }
const GAPS = [
  ['onset to registered', o => o.reg - o.onset],
  ['onset to sim swing start', o => o.simStart - o.onset],
  ['registered to sim swing start (back-dating)', o => o.simStart - o.reg],
  ['sim swing start to sim contact', o => o.hitW - o.simStart],
  ['registered to sim contact', o => o.hitW - o.reg],
  ['registered to stroke clip shown', o => o.shown - o.reg],
  ['onset to drawn bat moves fast', o => o.moves - o.onset],
  ['drawn bat moves to drawn contact (drawn downswing)', o => o.drawn - o.moves],
  ['sim contact frame to drawn contact frame', o => o.drawn - o.hitF],
  ['sim contact to drawn contact (between frames)', o => o.drawnT - o.hitW],
  ['sim contact frame to ball turns on screen', o => o.turns - o.hitF],
  ['ball turns on screen to drawn contact frame', o => o.drawn - o.turns],
  ['onset to ball turns on screen', o => o.turns - o.onset]
];
function table(sel, title) {
  const out = [`#### ${title}`, '', '| Gap (ms) | 60 Hz p10 / median / p90 | 120 Hz p10 / median / p90 |', '|---|---|---|'];
  for (const [n, f] of GAPS) { const cell = fps => { const a = sel.filter(o => o.fps === fps).map(f).filter(v => v != null && isFinite(v)); return a.length ? `${r0(q(a, 0.1))} / ${r0(q(a, 0.5))} / ${r0(q(a, 0.9))}` : '-'; }; out.push(`| ${n} | ${cell(60)} | ${cell(120)} |`); }
  return out.join('\n');
}
const hits = B.filter(o => o.hitW != null && o.drawn != null);
const lines = [];
lines.push(`Balls: ${B.length}; with a swing ${B.filter(o => o.simStart != null).length}; with a sim contact ${B.filter(o => o.hitW != null).length}; bowled slow motion before the contact on ${pc(B, o => o.slow)} of balls.`, '');
lines.push(table(B.filter(o => o.simStart != null && !o.slow), 'Every swing without the bowled slow motion (all bowlers and helpers; a sim tick is 1:1 with page time there)'), '');
const share = fps => { const a = hits.filter(o => o.fps === fps), f = frame(fps); return `${fps} Hz: the drawn contact frame comes after the sim contact by more than half a frame on ${pc(a, o => o.drawn - o.hitF > f / 2)} of hits, by more than 2 frames on ${pc(a, o => o.drawn - o.hitF > 2 * f)}; before it by a frame or more on ${pc(a, o => o.drawn - o.hitF <= -f + 0.5)}; after the ball has turned on screen on ${pc(a, o => o.turns != null && o.drawn > o.turns + 1)} (n ${a.length})`; };
lines.push('Share of hits where the drawn bat arrives late:', '', '- ' + share(60), '- ' + share(120), '');
// by bowler and helper: the median of the key gaps and the late-bat share, 60 Hz
const keys = [...new Set(B.map(o => o.bowler))], helpers = [...new Set(B.map(o => o.helper))];
lines.push('#### By bowler and helper (60 Hz): contact share, median sim contact frame to drawn contact frame (ms), drawn after the ball turned', '', '| Bowler | ' + helpers.join(' | ') + ' |', '|---|' + helpers.map(() => '---').join('|') + '|');
for (const k of keys) lines.push(`| ${k} | ` + helpers.map(h => { const a = B.filter(o => o.bowler === k && o.helper === h && o.fps === 60), c = a.filter(o => o.hitW != null && o.drawn != null); return `${pc(a, o => o.hitW != null)} hit, ${r0(q(c.map(o => o.drawn - o.hitF), 0.5))} ms, ${pc(c, o => o.turns != null && o.drawn > o.turns + 1)}`; }).join(' | ') + ' |');
lines.push('');
// bat to ball on screen: the sweet spot to the drawn ball at the sim's hit frame and at the drawn contact frame
lines.push(`Drawn sweet spot to drawn ball (m), median / p90: at the hit frame ${q(hits.map(o => o.gapAtHit), 0.5)?.toFixed(2)} / ${q(hits.map(o => o.gapAtHit), 0.9)?.toFixed(2)}; at the drawn contact frame ${q(hits.map(o => o.gapAtDrawn), 0.5)?.toFixed(2)} / ${q(hits.map(o => o.gapAtDrawn), 0.9)?.toFixed(2)}`);
// the cells the flicks became
const cells = {}; for (const o of B) cells[o.gram || o.cell || 'none'] = (cells[o.gram || o.cell || 'none'] || 0) + 1;
lines.push('', 'Strokes the flicks became (sim grammar): ' + Object.entries(cells).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
// the bowled slow motion (main.js bowledSlow: a ball on its way to the stumps eases the sim to 0.2x in its last 3.2 m, before the bat)
lines.push('', '#### Balls with and without the bowled slow motion before the contact (both frame rates)', '', '| | Balls | Bat on ball | Timing error, sim ms, median of size | Drawn contact more than 2 frames after the sim contact | Drawn bat to ball at the hit frame, m, median |', '|---|---|---|---|---|---|');
for (const [n, f] of [['no slow motion', o => !o.slow], ['slow motion before the contact', o => o.slow]]) { const a = B.filter(f), h = a.filter(o => o.hitW != null && o.drawn != null);
  lines.push(`| ${n} | ${a.length} | ${pc(a, o => o.hitW != null)} | ${r0(q(a.filter(o => o.errMs != null).map(o => Math.abs(o.errMs)), 0.5))} | ${pc(h, o => o.drawn - o.hitF > 2 * frame(o.fps))} | ${q(h.map(o => o.gapAtHit), 0.5)?.toFixed(2)} |`); }
if (simGap.length) lines.push('', `Drawn sweet spot to the sim's sweet spot (m), every swing frame median / p90 / max: ${q(simGap, 0.5).toFixed(3)} / ${q(simGap, 0.9).toFixed(3)} / ${q(simGap, 1).toFixed(3)}; on the hit frame median / p90: ${q(simGapHit, 0.5)?.toFixed(3)} / ${q(simGapHit, 0.9)?.toFixed(3)}`);
const txt = lines.join('\n'); console.log(txt);
if (!md) { const worst = [...hits].sort((a, b) => (b.drawn - b.hitF) - (a.drawn - a.hitF)).slice(0, 5).map(o => ({ bowler: o.bowler, helper: o.helper, fps: o.fps, gram: o.gram, errMs: o.errMs, simToDrawn: r0(o.drawn - o.hitF), slow: o.slow, regToHit: r0(o.hitW - o.reg), back: r0(o.back) })); console.log('\nworst:', JSON.stringify(worst)); }
