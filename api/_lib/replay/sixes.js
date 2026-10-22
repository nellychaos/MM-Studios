// Scout Sixes replay check (PLATFORM.md section 4): re-run a ranked Daily Field innings from its input log with the game's own
// replay pack (sixes/prototype/replay.js, written by the Sixes session), and compare the result with the record the player sent.
const C = require('../../../sixes/prototype/config.js');
const { replayInnings } = require('../../../sixes/prototype/replay.js');
const Games = require('../../../core/games.js');
const common = require('./common.js');

const HZ = C.hz || 240, MAX_BALL = 11;
const norm = log => (log || []).map(b => (b === 'W0' ? 'W' : String(b))).join(' '); // 'W' and 'W0' are the same wicket

function replay(rec, inputs) {
  const t0 = process.hrtime.bigint(), out = { game: 'sixes', matched: false, problems: [] };
  const done = () => { out.cpuMs = Math.round(Number(process.hrtime.bigint() - t0) / 1e6); return out; };
  const bad = common.shape(inputs, 'ball', 0, MAX_BALL); if (bad) { out.problems.push(bad); return done(); }
  const day = Object.assign({}, Games.today('sixes', rec.key), { rules: Games.get('sixes').rules });
  const r = replayInnings(day, rec, inputs);
  out.points = r.balls; out.simSeconds = Math.round(r.ticks / HZ); out.replayed = { log: norm(r.log), runs: r.runs, wkts: r.wkts, balls: r.balls };
  if (norm(rec.log) !== out.replayed.log) out.problems.push(`the ball log does not match the replay (sent ${norm(rec.log)}, replay ${out.replayed.log})`);
  if (+rec.runs !== r.runs || +rec.wkts !== r.wkts) out.problems.push(`the score does not match the replay (sent ${rec.runs}/${rec.wkts}, replay ${r.runs}/${r.wkts})`);
  if (+rec.balls !== r.balls) out.problems.push(`the balls faced do not match the replay (sent ${rec.balls}, replay ${r.balls})`);
  const lastLogged = Math.max(...inputs.map(e => e.ball));
  if (lastLogged >= r.balls) out.problems.push('the log goes on after the innings ended');
  out.pace = common.pace(inputs, 'ball', HZ); const pp = common.paceProblem(out.pace); if (pp) out.problems.push(pp);
  out.matched = !out.problems.length;
  return done();
}

module.exports = { replay };
