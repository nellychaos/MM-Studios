// Scout Sixes: replay a ranked Daily Field innings from its logged inputs, for the server's score check (api/_lib/replay/sixes.js).
// Needs only sim.js and config.js (no DOM). It plays the innings the way main.js plays a ranked daily:
// - ball n: seed = daily seed + n * 7919 (>>> 0), bowler = bowlerAt(): the over's bowler (attack[floor(n / 6) % length]; before 2026-10-23 attack[n % length]), the config for the day's ground (Sim.applyVenue),
//   the record's bat, the helper's assist level (C.assist.tier: Coach 1.6, Hints 1.1, Light 0.6, Off 0.3: the daily never mixes in the bowler's tier),
//   no nets delivery, and the over's field (C.fieldOver);
// - before each Sim.step, every logged input of that ball whose tick is the sim's tick is applied, in log order (main.js send() logs
//   { tick: S.tick, ball: G.ball, ...ev } before the step, from the input handlers and from hipTick inside the step loop);
// - the innings ends after the day's balls or wickets (core/games.js ruleOf; 12 and 3 before 2026-11-02), or when a chase
//   (a weekly event, day.target) reaches its target, as main.js innOver() ends it.
// Returns { log, runs, wkts, balls, ticks } with the log in the registry format: runs, 'W', or 'W<n>' for a wicket after n completed runs.
const C0 = require('./config.js'), Sim = require('./sim.js');

// the bowlers change ends each over from the Daily Field of 2026-10-23 (Nelson, 2026-10-22); earlier days changed bowler every ball
const OVER_BY_OVER_FROM = '2026-10-23';
const bowlerAt = (attack, n, key) => attack[(!key || key >= OVER_BY_OVER_FROM ? Math.floor(n / 6) : n) % attack.length];
const VENUE_OF = { kolkata: 'subcontinent', nw8: 'english', mcg: 'aussie' }; // registry ground keys -> the config's ground keys (src/ui/menu.js)
const HELPERS = { Coach: 'beginner', Hints: 'intermediate', Light: 'advanced', Off: 'elite' }; // src/ui/menu.js: the helper sets the tier assists

function replayInnings(day, rec, inputs, opts = {}) {
  // its own copy every call: Sim.applyVenue returns the shared config for an unknown ground, and the replay sets bat, assist and field on it
  const venue = VENUE_OF[day.ground] || day.ground, C = JSON.parse(JSON.stringify(Sim.applyVenue(C0, venue)));
  if (rec && rec.bat && C.bats && C.bats[rec.bat]) C.batId = rec.bat;
  if (opts.batMods && Object.keys(opts.batMods).length) C.batMods = opts.batMods; // the bat's upgrade steps (sim.js batKit), from the record's equip
  const tier = HELPERS[(rec && rec.helper) || 'Hints'] || 'intermediate', level = C.assist.tier[tier] ?? null;
  const attack = day.attack && day.attack.length ? day.attack : C.tiers[tier].bowlers, R = C.rules || { balls: 12, wickets: 3 };
  const maxBalls = (day.rules && day.rules.balls) || C.ballsPerInnings || 12, maxWkts = (day.rules && day.rules.wickets) || C.wickets || 3;
  const byBall = new Map(); for (const ev of inputs || []) { const b = ev.ball | 0; if (!byBall.has(b)) byBall.set(b, []); byBall.get(b).push(ev); }
  const limit = opts.maxTicks || 240 * 60; // a ball never runs a minute
  const log = []; let runs = 0, wkts = 0, ticks = 0;
  for (let n = 0; n < maxBalls && wkts < maxWkts; n++) {
    C.netsPick = null; C.assistLevel = level; C.fieldOver = Math.floor(n / 6) + 1 + ((C.fieldSets && C.fieldSets.pick && C.fieldSets.pick.t20OverOffset) || 0);
    const S = Sim.create(C, (day.seed + n * 7919) >>> 0, bowlerAt(attack, n, day.key || (rec && rec.key)));
    const evs = byBall.get(n) || []; let i = 0;
    while (S.phase !== 'done' && S.tick < limit) {
      while (i < evs.length && evs[i].tick <= S.tick) { const { tick, ball, ms, ...ev } = evs[i++]; if (tick === S.tick) Sim.input(S, ev); }
      Sim.step(S);
    }
    ticks += S.tick;
    if (S.phase !== 'done') break; // a ball that never ends: the replay stops here, and the server sees a short log
    const r = S.result; runs += r.runs | 0; if (r.out) wkts++;
    log.push(r.out ? (r.runs ? 'W' + r.runs : 'W') : r.runs | 0);
    if (opts.stopAfterBalls && log.length >= opts.stopAfterBalls) break;
    if (day.target > 0 && runs >= day.target) break;
  }
  return { log, runs, wkts, balls: log.length, ticks };
}

if (typeof module !== 'undefined') module.exports = { replayInnings, bowlerAt, OVER_BY_OVER_FROM, VENUE_OF, HELPERS };
