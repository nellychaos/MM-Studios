// Scout Kick calibration: fit the evaluator's chance models to outcomes. node kick/calib.js [--seeds 600] [--data real.jsonl] [--real-weight 1] [--write]
// Samples: every option in a moment, at several waits, struck many times with a human's spread (aim and pace jitter), played by the
// sim. Each sample is a record { kind: 'ground'|'air'|'carry'|'shot', f: [features], y: 0|1, src }. Real event data plugs in through
// the same record: an adapter turns a StatsBomb 360 freeze frame, or a Metrica or SkillCorner tracking frame at the moment of the pass,
// into a state { A: attackers [[x,z]], D: defenders [[x,z]], K: [x,z] } in our pitch frame (x across, z to the goal line at 0), then
// calls KickMoments.FEAT with the same inputs, and writes y from the event outcome (pass complete, carry kept, shot scored).
// --data takes that jsonl and fits on sim plus real (real weighted by --real-weight), or on real only with --real-only.
const G = require('./moments.js'), RU = require('./rules.js'), fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; }, has = k => process.argv.includes(k);
const KINDS = ['ground', 'air', 'carry', 'shot'], kindOf = o => o.kind === 'pass' ? (o.air ? 'air' : 'ground') : o.kind;
function sample(s0, s1, reps = 3) { const out = [], R = G.rng(991);
  for (let s = s0; s < s1; s++) { const M = s % 2 ? G.make(s, { difficulty: [.2, .5, .8][s % 3] }) : G.build(s, 0, { phase: G.PHASE_IDS[(s >> 1) % 6], difficulty: [.2, .5, .8][s % 3] }), path = RU.bot(M).lines;
    // every touch of the bot's move is a state to sample from: the first touch, then wherever the move got to
    for (let k = 0; k < path.length; k++) { const pre = path.slice(0, k), r0 = RU.play(M, pre); if (r0.end !== 'open') break;
      for (const w of [0, .6, 1.2, 2]) { const cl = RU.closedAt(M, r0.ev, r0.h, r0.T, r0.T + w); if (cl != null) break;
        const E = G.options(M, r0.T + w, r0.ev, r0.h);
        for (const o of E.list) { if (o.offside) continue; const kd = kindOf(o);
          for (let n = 0; n < (kd === 'shot' ? reps * 10 : reps); n++) { const l = RU.lineFor(E.B, o), last = l.pts.length - 1, sp = kd === 'shot' ? .9 : kd === 'carry' ? .4 : 1.2;
            const jx = (R() + R() - 1) * sp, jz = (R() + R() - 1) * sp; l.pts = l.pts.map((p, i) => [G.cm(p[0] + jx * i / last), G.cm(p[1] + jz * i / last)]); l.ms = Math.round(l.ms * (.88 + R() * .24)); l.t = w;
            const d = RU.play(M, pre.concat([l])).dec[k]; if (!d || d.out === 'closed' || d.out === 'time') continue;
            const y = kd === 'shot' ? +(d.out === 'goal') : kd === 'carry' ? +(d.out === 'carry') : +(d.out === 'pass' && d.chosen === o.id);
            out.push({ kind: kd, f: o.f, y, old: old(kd, o.f), src: 'sim', out: d.out }); } } } } }
  return out; }
// the pre-calibration model (for the before figure): lane survival with flat discounts; the shot was block survival alone
function old(k, f) { if (k === 'ground') return f[1] * (.97 - f[3] * 20 * .003) * (1 - .25 * f[4]); if (k === 'air') return f[1] * (.86 - f[3] * 20 * .003) * (1 - .25 * f[4]); if (k === 'carry') return f[1]; return f[3]; }
// logistic regression by Newton's method with a small ridge
function fit(rows, dim, lam = 1e-2) { let w = new Array(dim).fill(0);
  for (let it = 0; it < 30; it++) { const g = new Array(dim).fill(0), H = [...Array(dim)].map(() => new Array(dim).fill(0));
    for (const r of rows) { const z = r.f.reduce((a, v, i) => a + v * w[i], 0), p = 1 / (1 + Math.exp(-z)), q = p * (1 - p) * (r.wt || 1);
      for (let i = 0; i < dim; i++) { g[i] += (p - r.y) * r.f[i] * (r.wt || 1); for (let j = 0; j < dim; j++) H[i][j] += q * r.f[i] * r.f[j]; } }
    for (let i = 1; i < dim; i++) { g[i] += lam * w[i]; H[i][i] += lam; } /* ridge on the slopes, not the intercept */
    const step = solve(H, g); w = w.map((v, i) => v - step[i]); if (Math.max(...step.map(Math.abs)) < 1e-7) break; }
  return w.map(v => Math.round(v * 1e4) / 1e4); }
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; } }
  return M.map((r, i) => r[n] / r[i]); }
// calibration error: expected calibration error over ten bins, and the Brier score
function err(rows, pf) { const B = [...Array(10)].map(() => [0, 0, 0]); let br = 0;
  for (const r of rows) { const p = Math.min(1, Math.max(0, pf(r))), b = Math.min(9, Math.floor(p * 10)); B[b][0]++; B[b][1] += p; B[b][2] += r.y; br += (p - r.y) ** 2; }
  let ece = 0; for (const b of B) if (b[0]) ece += Math.abs(b[1] - b[2]) / rows.length; return { n: rows.length, ece: +ece.toFixed(3), brier: +(br / rows.length).toFixed(3), rate: +(rows.reduce((a, r) => a + r.y, 0) / rows.length).toFixed(3) }; }
const sig = (w, f) => 1 / (1 + Math.exp(-f.reduce((a, v, i) => a + v * w[i], 0)));
if (require.main === module) {
  const N = +arg('--seeds', 600), ck = arg('--checkpoint', null);
  /* --checkpoint dir: samples go to disk in chunks of 25 seeds, keyed by the code's hash, so an interrupted run resumes where it stopped */
  const tag = require('crypto').createHash('sha1').update(['moments.js', 'sim.js', 'physics.js', 'rules.js', 'cards.js'].map(f => fs.readFileSync(__dirname + '/' + f, 'utf8').replace(/\/\*CAL\*\/[^\n]*?\/\*CAL\*\//, '')).join('')).digest('hex').slice(0, 10);
  const chunked = (a, b) => { if (!ck) return sample(a, b); fs.mkdirSync(ck, { recursive: true }); let out = []; for (let c = a; c < b; c += 25) { const f = `${ck}/${tag}-${c}-${Math.min(b, c + 25)}.json`;
    if (fs.existsSync(f)) out = out.concat(JSON.parse(fs.readFileSync(f, 'utf8'))); else { const r = sample(c, Math.min(b, c + 25)); fs.writeFileSync(f + '.tmp', JSON.stringify(r)); fs.renameSync(f + '.tmp', f); out = out.concat(r); console.error('chunk', c, r.length); } } return out; };
  const train = chunked(1, N + 1), test = chunked(5001, 5001 + Math.round(N / 2));
  let real = []; if (arg('--data')) real = fs.readFileSync(arg('--data'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).map(r => Object.assign(r, { wt: +arg('--real-weight', 1), src: r.src || 'real' }));
  const pool = (has('--real-only') ? [] : train).concat(real), W = {}, now = G.CAL, rep = {};
  for (const k of KINDS) { const rows = pool.filter(r => r.kind === k); W[k] = rows.length > 30 ? fit(rows, rows[0].f.length, k === 'shot' ? 2 : 1e-2) : now[k]; /* the shot has few positives: a firm ridge stops one feature running off (it was -51) */
    const t = test.filter(r => r.kind === k); rep[k] = { before: err(t, r => r.old), current: err(t, r => sig(now[k], r.f)), after: err(t, r => sig(W[k], r.f)) }; }
  console.log(JSON.stringify(rep, null, 1)); console.log('weights', JSON.stringify(W));
  if (has('--write')) { const p = __dirname + '/moments.js', s = fs.readFileSync(p, 'utf8'); fs.writeFileSync(p, s.replace(/\/\*CAL\*\/[^\n]*?\/\*CAL\*\//, `/*CAL*/const CAL = ${JSON.stringify(W)};/*CAL*/`)); console.log('written to moments.js'); } }
module.exports = { sample, fit, err, KINDS };
