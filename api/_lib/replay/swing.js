// The Scout Golf v3 replay check: re-runs a Daily Round (3 holes) or a Weekend 9 from its stroke log with the game's own
// files (golf-v3/sim.js, holes.js, rules.js) and compares the scorecard. Log entries: { tick, hole (1..9), type: 'stroke', a, p, sx, sy, club, ms } plus, with the new skill controls, { c, path, wob, tx, ty } (see golf-v3/swing.js), and set: the club set id (sim.js SETS), whose stat mods the replay applies.
const Rules = require('../../../golf-v3/rules.js'), Sim = require('../../../golf-v3/sim.js'), common = require('./common.js');
const RW = require('../../../core/mm-studios-rewards.js');
const MAX_STROKES = 9 * 12;
const shape = (inputs, holes) => {
  const bad = common.shape(inputs, 'hole', 1, holes); if (bad) return bad;
  if (inputs.length > MAX_STROKES) return 'too many strokes in the log';
  for (const e of inputs) {
    if (e.type !== 'stroke' || !Number.isInteger(e.ms) || e.ms < 1 || e.ms > 60000) return 'a log entry is not a stroke';
    const ints = [[e.a, 0, 35999], [e.p, 0, 1000], [e.sx, -10, 10], [e.sy, -10, 10]];
    if (!ints.every(([v, lo, hi]) => Number.isInteger(v) && v >= lo && v <= hi)) return 'a stroke has bad numbers';
    if (!Sim.CLUBS.some(c => c.id === e.club)) return 'a stroke has an unknown club';
    if (e.set != null && !(typeof e.set === 'string' && Object.prototype.hasOwnProperty.call(Sim.SETS, e.set))) return 'a stroke has an unknown club set';
    if (e.up != null && !(typeof e.up === 'object' && Object.entries(e.up).every(([k, v]) => ['dist', 'forg'].includes(k) && typeof v === 'number' && v >= 0 && v <= 0.05))) return 'a stroke has bad upgrades';
    if (e.c != null) { // new skill controls: the gesture as integers
      if (!['swing', 'flick', 'push'].includes(e.c)) return 'a stroke has an unknown gesture';
      if (![[e.path, -30, 30], [e.wob, 0, 100]].every(([v, lo, hi]) => Number.isInteger(v) && v >= lo && v <= hi)) return 'a stroke has bad gesture numbers';
      if (e.tx != null && !(Number.isInteger(e.tx) && Number.isInteger(e.ty) && Math.abs(e.tx) <= 100000 && Math.abs(e.ty) <= 100000)) return 'a stroke has a bad target'; }
  }
  return null;
};
function replay(rec, inputs) {
  const t0 = process.hrtime.bigint(), out = { game: 'swing', matched: false, problems: [] };
  const done = () => { out.cpuMs = Math.round(Number(process.hrtime.bigint() - t0) / 1e6); return out; };
  const mode = rec.mode === 'weekend' ? 'weekend' : 'daily', R = Rules.round(rec.key, mode);
  if (rec.level != null && !Rules.LEVELS[rec.level]) { out.problems.push('the record has an unknown assist level'); return done(); }
  R.level = rec.level; // the round's assist level: Beginner and Amateur help the strike in the sim (rules.js LEVELS), so the replay plays at the record's level
  const bad = shape(inputs, R.holes.length); if (bad) { out.problems.push(bad); return done(); }
  // the club set and its upgrade steps (REWARDS.md): every stroke's set and up must be the record's equip (the starter set with none), and
  // the server checks the equip is the player's own. A stroke with another set, or bigger steps, does not match
  const eq = rec.equip, it = eq && RW.item(eq.id), set = it ? it.equip : 'starter', want = JSON.stringify(eq ? RW.mods(eq.id, eq.up) : {});
  if (eq && (!it || it.slot !== 'clubs')) { out.problems.push('unknown club set'); return done(); }
  if (inputs.some(e => (e.set || 'starter') !== set || JSON.stringify(e.up || {}) !== want)) { out.problems.push('the club set or its upgrades do not match the record'); return done(); }
  const r = Rules.recordFrom(R, inputs);
  out.points = inputs.length; out.simSeconds = 0; out.replayed = { strokes: r.strokes, putts: r.putts, total: r.total, precision: r.precision };
  if (JSON.stringify(rec.holes || []) !== JSON.stringify(r.holes)) out.problems.push('the holes do not match the day');
  if (JSON.stringify(rec.strokes || []) !== JSON.stringify(r.strokes)) out.problems.push(`the strokes do not match the replay (sent ${(rec.strokes || []).join(',')}, replay ${r.strokes.join(',')})`);
  if (+rec.total !== r.total || +rec.toPar !== r.toPar) out.problems.push(`the total does not match the replay (sent ${rec.total}, replay ${r.total})`);
  if (JSON.stringify(rec.putts || []) !== JSON.stringify(r.putts)) out.problems.push('the putts do not match the replay');
  if (!rec.abandoned && r.abandoned) out.problems.push('the log ends before the round does');
  out.pace = { checked: false };
  out.matched = !out.problems.length;
  return done();
}
module.exports = { replay, shape };
