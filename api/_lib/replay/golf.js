// The Scout Golf replay check: re-runs a ranked Daily Round from its stroke log with the game's own flight engine and rules
// (golf/flight.js, golf/holes.js, golf/rules.js) and compares the scorecard. Log entries: { tick, hole (1..3), type: 'stroke', a, p, sx, sy, ms }.
const Rules = require('../../../golf/rules.js'), common = require('./common.js');
const MAX_HOLES = 3, MAX_STROKES = 40;
const shape = inputs => {
  const bad = common.shape(inputs, 'hole', 1, MAX_HOLES); if (bad) return bad;
  if (inputs.length > MAX_STROKES) return 'too many strokes in the log';
  for (const e of inputs) {
    if (e.type !== 'stroke' || !Number.isInteger(e.ms) || e.ms < 1 || e.ms > 60000) return 'a log entry is not a stroke';
    const ints = [[e.a, 0, 35999], [e.p, 0, 1000], [e.sx, -10, 10], [e.sy, -10, 10]];
    if (!ints.every(([v, lo, hi]) => Number.isInteger(v) && v >= lo && v <= hi)) return 'a stroke has bad numbers';
  }
  return null;
};
function replay(rec, inputs) {
  const t0 = process.hrtime.bigint(), out = { game: 'golf', matched: false, problems: [] };
  const done = () => { out.cpuMs = Math.round(Number(process.hrtime.bigint() - t0) / 1e6); return out; };
  const bad = shape(inputs); if (bad) { out.problems.push(bad); return done(); }
  const R = Rules.round(rec.key), r = Rules.recordFrom(R, inputs);
  out.points = inputs.length; out.simSeconds = 0; out.replayed = { strokes: r.strokes, putts: r.putts, total: r.total };
  if (JSON.stringify(rec.holes || []) !== JSON.stringify(r.holes)) out.problems.push('the holes do not match the day');
  if (JSON.stringify(rec.strokes || []) !== JSON.stringify(r.strokes)) out.problems.push(`the strokes do not match the replay (sent ${(rec.strokes || []).join(',')}, replay ${r.strokes.join(',')})`);
  if (+rec.total !== r.total || +rec.toPar !== r.toPar) out.problems.push(`the total does not match the replay (sent ${rec.total}, replay ${r.total})`);
  if (JSON.stringify(rec.putts || []) !== JSON.stringify(r.putts)) out.problems.push('the putts do not match the replay');
  if (!rec.abandoned && r.abandoned) out.problems.push('the log ends before the round does');
  out.pace = { checked: false }; // a golfer thinks between strokes, so wall-clock pace says nothing here
  out.matched = !out.problems.length;
  return done();
}
module.exports = { replay, shape };
