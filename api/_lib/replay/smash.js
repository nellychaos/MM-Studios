// Scout Smash replay check (PLATFORM.md section 4): re-run a ranked Daily Tiebreak from its input log with the game's own
// deterministic sim, and compare the result with the record the player sent. Mirrors smash/game.js startMatch and newPoint:
// the match starts from the daily's first server; point p (1-based, as logged) uses seed (daily seed + (p - 1) x 7919),
// the kit and helper of the match, and the server and side the score gives at that point.
const C = require('../../../smash/config.js');
const Sim = require('../../../smash/sim.js');
const Sc = require('../../../smash/scoring.js');
const Games = require('../../../core/games.js');

const HZ = C.hz || 240, MAX_POINT_S = 300, MAX_POINTS = 80;

// the kit and helper ids: from rec.kit when the game sends them, else from the names in the record
function kitOf(rec) {
  const k = rec.kit || {};
  const racquet = k.racquet || Object.keys(C.racquets).find(id => C.racquets[id].name === rec.racquet);
  const m = /^(.*) (\d+(?:\.\d+)?) lb$/.exec(String(rec.strings || ''));
  const strings = k.strings || (m && Object.keys(C.strings).find(id => C.strings[id].name === m[1]));
  const tension = k.tension != null ? +k.tension : m ? +m[2] : null;
  const guides = k.guides || Object.keys(C.guides).find(id => C.guides[id].label === rec.helper);
  const missing = [!racquet && 'racquet', !strings && 'strings', tension == null && 'tension', !guides && 'helper'].filter(Boolean);
  return { racquet, strings, tension, guides, missing };
}

// a log that cannot be real: bad shapes, ticks that run backwards, points out of order
function shape(inputs) {
  if (!Array.isArray(inputs) || !inputs.length) return 'no input log';
  let lastP = 0, lastT = -1;
  for (const e of inputs) {
    if (!e || typeof e !== 'object' || !Number.isInteger(e.tick) || e.tick < 0 || !Number.isInteger(e.point) || e.point < 1 || e.point > MAX_POINTS) return 'a log entry is not { tick, point, type }';
    if (e.point < lastP) return 'points run backwards in the log';
    if (e.point === lastP && e.tick < lastT) return 'ticks run backwards inside a point';
    lastP = e.point; lastT = e.tick;
  }
  return null;
}

// slow motion: with wall-clock stamps (ms), the real time between inputs must match the sim time. At 0.25x speed it is 4x.
function pace(inputs) {
  const ratios = [];
  for (let i = 1; i < inputs.length; i++) {
    const a = inputs[i - 1], b = inputs[i];
    if (a.point !== b.point || !Number.isFinite(a.ms) || !Number.isFinite(b.ms)) continue;
    const simS = (b.tick - a.tick) / HZ; if (simS < 0.5) continue; // short gaps are frame jitter
    ratios.push((b.ms - a.ms) / 1000 / simS);
  }
  if (ratios.length < 5) return { checked: false };
  ratios.sort((x, y) => x - y); const median = ratios[ratios.length >> 1];
  return { checked: true, median: Math.round(median * 100) / 100, samples: ratios.length, ok: median >= 0.7 && median <= 1.5 };
}

function replay(rec, inputs) {
  const t0 = process.hrtime.bigint(), out = { game: 'smash', matched: false, problems: [] };
  const done = () => { out.cpuMs = Number(process.hrtime.bigint() - t0) / 1e6; out.cpuMs = Math.round(out.cpuMs); return out; };
  const bad = shape(inputs); if (bad) { out.problems.push(bad); return done(); }
  const kit = kitOf(rec); if (kit.missing.length) { out.problems.push('unknown kit: ' + kit.missing.join(', ')); return done(); }
  const day = Games.today('smash', rec.key), fmt = C.formats[C.daily.format];
  const byPoint = new Map(); for (const { point, ms, ...e } of inputs) { if (!byPoint.has(point)) byPoint.set(point, []); byPoint.get(point).push(e); }
  const lastLogged = Math.max(...byPoint.keys());
  const M = Sc.newMatch(fmt, day.firstServer), st = { H: { winners: 0, errors: 0, aces: 0, df: 0 }, O: { winners: 0, errors: 0, aces: 0, df: 0 } };
  let ticks = 0, p = 1;
  for (; M.winner == null && p <= lastLogged; p++) {
    const setup = { seed: (day.seed + (p - 1) * 7919) >>> 0, opp: day.opp, surface: day.surface, racquet: kit.racquet, strings: kit.strings, tension: kit.tension,
      guides: kit.guides, server: Sc.serverOf(M) === 0 ? 'H' : 'O', side: Sc.sideOf(M) };
    const S = Sim.run(C, setup, byPoint.get(p) || [], null, MAX_POINT_S);
    ticks += S.tick;
    if (!S.result) { out.problems.push(`point ${p} does not finish in the replay`); break; }
    const w = S.result.winner, l = w === 'H' ? 'O' : 'H', how = S.result.how;
    if (how === 'ace') st[w].aces++; else if (how === 'double fault') st[l].df++; else if (how === 'winner' || how === 'service winner') st[w].winners++; else st[l].errors++;
    Sc.point(M, w === 'H' ? 0 : 1);
  }
  out.points = M.log.length; out.simSeconds = Math.round(ticks / HZ); out.replayed = { log: M.log.join(''), score: [...M.points], won: M.winner === 0, errors: st.H.errors };
  if (!rec.abandoned && M.winner == null) out.problems.push(`the log ends before the match does (${M.points.join('-')} after ${M.log.length} points)`);
  if (p <= lastLogged && M.winner != null) out.problems.push('the log goes on after the match ended');
  const recLog = (rec.log || []).join('');
  if (recLog !== out.replayed.log) out.problems.push(`the point log does not match the replay (sent ${recLog}, replay ${out.replayed.log})`);
  if (JSON.stringify(rec.score) !== JSON.stringify(out.replayed.score)) out.problems.push(`the score does not match the replay (sent ${(rec.score || []).join('-')}, replay ${out.replayed.score.join('-')})`);
  if (!!rec.won !== out.replayed.won) out.problems.push('the winner does not match the replay');
  if (rec.stats && Number.isFinite(+rec.stats.errors) && +rec.stats.errors !== st.H.errors) out.problems.push(`unforced errors do not match the replay (sent ${rec.stats.errors}, replay ${st.H.errors})`);
  const sp = pace(inputs); out.pace = sp;
  if (sp.checked && !sp.ok) out.problems.push(`the real time between inputs is ${sp.median}x the game time (slow motion or a sped-up clock)`);
  out.matched = !out.problems.length;
  return done();
}

module.exports = { replay, kitOf, shape, pace };
