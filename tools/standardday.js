// Pin "today" to the latest day, today or before, on which every game's Daily plays its standard rule (core/games.js dailyRules: Smash
// Sprint, Comeback and Super tiebreak, Sixes Last pair, Blitz and Long handle change the Daily by weekday; Monday, Wednesday and Friday
// are standard). A test that plays the Daily with fixed scores (a 7-4 tiebreak, a 12-ball innings) calls it with the core first, so its
// scores stay legal on every weekday:
//   const M = require('../core/mm-studios-core.js'); require('../tools/standardday.js')(M);
// Only the day key moves (Core.dateKey() with no argument, which the API also reads for "today"); the clock does not, so the server's
// time checks (Date.now() against Postgres now()) stay right. The rules of each day are checked in api/replay-test.js.
const Games = require('../core/games.js');
const isStandard = key => Games.list().every(g => !g.ruleOf || g.ruleOf(key).id === 'standard');
module.exports = function standardDay(Core) {
  const real = Core.dateKey; let key = real(), n = 0;
  while (n++ < 7 && !isStandard(key)) key = Core.prevKey(key);
  if (key !== real()) Core.dateKey = d => d ? real(d) : key;
  return key;
};
