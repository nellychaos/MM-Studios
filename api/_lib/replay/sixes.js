// Scout Sixes replay check (PLATFORM.md section 4): re-run a ranked Daily Field innings (under its day's rule), or a weekly event chase
// (rec.event = its week), from its input log with the game's own replay pack (sixes/prototype/replay.js), and compare the result
// with the record the player sent.
const C = require('../../../sixes/prototype/config.js');
const { replayInnings } = require('../../../sixes/prototype/replay.js');
const Games = require('../../../core/games.js');
const common = require('./common.js');
const RW = require('../../../core/mm-studios-rewards.js');

const HZ = C.hz || 240;
const norm = log => (log || []).map(b => (b === 'W0' ? 'W' : String(b))).join(' '); // 'W' and 'W0' are the same wicket

// the day's Daily Field with its rule (core/games.js), or the event of the week: a chase that ends when the target is reached
function dayOf(rec) {
  if (rec.event) { const e = Games.event('sixes', rec.event); if (!e || e.week !== rec.event) return null;
    return { key: e.week, seed: e.seed, ground: e.ground, attack: e.attack, rules: { balls: e.balls, wickets: e.wickets }, target: e.target }; }
  return Games.today('sixes', rec.key); // describe() gives the day's rules
}
function replay(rec, inputs) {
  const t0 = process.hrtime.bigint(), out = { game: 'sixes', matched: false, problems: [] };
  const done = () => { out.cpuMs = Math.round(Number(process.hrtime.bigint() - t0) / 1e6); return out; };
  const day = dayOf(rec); if (!day) { out.problems.push('no event in that week'); return done(); }
  const bad = common.shape(inputs, 'ball', 0, day.rules.balls - 1); if (bad) { out.problems.push(bad); return done(); }
  // the bat's upgrade steps (REWARDS.md): the record's equip must be the bat it batted with; the server checks it is the player's own
  const eq = rec.equip, it = eq && RW.item(eq.id); if (eq && (!it || it.equip !== (rec.bat || C.batId))) { out.problems.push('the equipment does not match the bat'); return done(); }
  const r = replayInnings(day, rec, inputs, { batMods: eq ? RW.mods(eq.id, eq.up) : null });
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

module.exports = { replay, dayOf };
