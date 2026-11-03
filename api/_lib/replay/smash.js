// Scout Smash replay check (PLATFORM.md section 4): re-run a ranked Daily Tiebreak, or a weekly event attempt (rec.event = its week),
// from its input log with the game's own deterministic sim, and compare the result with the record the player sent. Mirrors
// smash/game.js startMatch and newPoint: the match starts from the challenge's first server and start score (the day's rule or the
// event, DEPTH.md); point p (1-based, as logged) uses seed (challenge seed + (p - 1) x 7919), the kit and helper of the match, and
// the server and side the score gives at that point.
const C = require('../../../smash/config.js');
const Sim = require('../../../smash/sim.js');
const Sc = require('../../../smash/scoring.js');
const Games = require('../../../core/games.js');
const RW = require('../../../core/mm-studios-rewards.js');

const HZ = C.hz || 240, MAX_POINT_S = 300, MAX_POINTS = 80, MAX_SET_POINTS = 240;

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

const common = require('./common.js');
const shape = (inputs, max) => common.shape(inputs, 'point', 1, max || MAX_POINTS), pace = inputs => common.pace(inputs, 'point', HZ);
// what the record was played under: the daily of its day (with the day's rule), or the event of its week
function challengeOf(rec) {
  if (rec.event) { const e = Games.event('smash', rec.event); return e && e.week === rec.event ? { opp: e.opp, surface: e.surface, format: e.format, start: e.start, seed: e.seed, firstServer: e.firstServer } : null; }
  const d = Games.today('smash', rec.key); return { opp: d.opp, surface: d.surface, format: d.rule.format, start: d.rule.start, seed: d.seed, firstServer: d.firstServer };
}

function replay(rec, inputs) {
  const t0 = process.hrtime.bigint(), out = { game: 'smash', matched: false, problems: [] };
  const done = () => { out.cpuMs = Number(process.hrtime.bigint() - t0) / 1e6; out.cpuMs = Math.round(out.cpuMs); return out; };
  const day = challengeOf(rec); if (!day) { out.problems.push('no event in that week'); return done(); }
  const fmt = C.formats[day.format];
  const bad = shape(inputs, fmt.tiebreakOnly ? MAX_POINTS : MAX_SET_POINTS); if (bad) { out.problems.push(bad); return done(); }
  const kit = kitOf(rec); if (kit.missing.length) { out.problems.push('unknown kit: ' + kit.missing.join(', ')); return done(); }
  // the racquet's upgrade steps (REWARDS.md): the record's equip must be the racquet it played with; the server checks it is the player's own
  const eq = rec.equip, it = eq && RW.item(eq.id); if (eq && (!it || it.equip !== kit.racquet)) { out.problems.push('the equipment does not match the racquet'); return done(); }
  const mods = eq ? RW.mods(eq.id, eq.up) : null;
  const byPoint = new Map(); for (const { point, ms, ...e } of inputs) { if (!byPoint.has(point)) byPoint.set(point, []); byPoint.get(point).push(e); }
  const lastLogged = Math.max(...byPoint.keys());
  const M = Sc.newMatch(fmt, day.firstServer), st = { H: { winners: 0, errors: 0, aces: 0, df: 0 }, O: { winners: 0, errors: 0, aces: 0, df: 0 } };
  if (day.start) M.points = [...day.start]; // the start score: the log holds only the points played
  let ticks = 0, p = 1;
  for (; M.winner == null && p <= lastLogged; p++) {
    const setup = { seed: (day.seed + (p - 1) * 7919) >>> 0, opp: day.opp, surface: day.surface, racquet: kit.racquet, strings: kit.strings, tension: kit.tension,
      guides: kit.guides, server: Sc.serverOf(M) === 0 ? 'H' : 'O', side: Sc.sideOf(M), ...(mods && Object.keys(mods).length ? { mods } : {}) };
    const S = Sim.run(C, setup, byPoint.get(p) || [], null, MAX_POINT_S);
    ticks += S.tick;
    if (!S.result) { out.problems.push(`point ${p} does not finish in the replay`); break; }
    const w = S.result.winner, l = w === 'H' ? 'O' : 'H', how = S.result.how;
    if (how === 'ace') st[w].aces++; else if (how === 'double fault') st[l].df++; else if (how === 'winner' || how === 'service winner') st[w].winners++; else st[l].errors++;
    Sc.point(M, w === 'H' ? 0 : 1);
  }
  out.points = M.log.length; out.simSeconds = Math.round(ticks / HZ); out.replayed = { log: M.log.join(''), score: fmt.tiebreakOnly ? [...M.points] : [...M.setsWon], won: M.winner === 0, errors: st.H.errors };
  if (!rec.abandoned && M.winner == null) out.problems.push(`the log ends before the match does (${M.points.join('-')} after ${M.log.length} points)`);
  if (p <= lastLogged && M.winner != null) out.problems.push('the log goes on after the match ended');
  const recLog = (rec.log || []).join('');
  if (recLog !== out.replayed.log) out.problems.push(`the point log does not match the replay (sent ${recLog}, replay ${out.replayed.log})`);
  if (JSON.stringify(rec.score) !== JSON.stringify(out.replayed.score)) out.problems.push(`the score does not match the replay (sent ${(rec.score || []).join('-')}, replay ${out.replayed.score.join('-')})`);
  if (!!rec.won !== out.replayed.won) out.problems.push('the winner does not match the replay');
  if (rec.stats && Number.isFinite(+rec.stats.errors) && +rec.stats.errors !== st.H.errors) out.problems.push(`unforced errors do not match the replay (sent ${rec.stats.errors}, replay ${st.H.errors})`);
  const sp = pace(inputs); out.pace = sp;
  const pp = common.paceProblem(sp); if (pp) out.problems.push(pp);
  out.matched = !out.problems.length;
  return done();
}

module.exports = { replay, kitOf, shape, pace, challengeOf };
