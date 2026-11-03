// MMS_FAKE_DAY=YYYY-MM-DD: every Node process started with NODE_OPTIONS="--require <this file>" lives on that day (UTC). The time of day
// and the clock run as usual; only the date moves. For proving the tests on each weekday, as the Daily rules change by weekday
// (core/games.js dailyRules; REGRESSION.md). tools/smoke.mjs moves the page's date the same way. Never loaded by the games.
const day = process.env.MMS_FAKE_DAY;
if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
  const R = Date, real = R.now(), shift = R.parse(day + 'T00:00:00Z') + (real % 864e5) - real;
  function D(...a) { if (!new.target) return new R(R.now() + shift).toString(); return a.length ? new R(...a) : new R(R.now() + shift); }
  D.prototype = R.prototype; D.now = () => R.now() + shift; D.parse = R.parse; D.UTC = R.UTC;
  global.Date = D;
}
