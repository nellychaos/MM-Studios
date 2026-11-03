// node core/loop-test.js: the Daily loop (docs/systems-design.md 2.4): the streak freeze, the daily goals and the archive.
// npm test runs it after the progress checks.
const M = require('./mm-studios-core.js'), G = require('./games.js'), fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const days = (from, n) => Array.from({ length: n }, (_, i) => M.addDays(from, i));
// a device with a game's dailies played on the given days
function device(game, played) { const be = M.memoryBackend(), recs = {}; for (const k of played) recs[k] = { key: k, no: 1, won: true, score: [7, 3], log: [] }; be('mms.daily.' + game, JSON.stringify(recs)); be('mms.migrated.' + game, '2026-10-20'); return be; }

// ---- the streak freeze ----
{ const run = days('2026-10-21', 7), be = device('smash', run), S = M.localStore({ game: 'smash', backend: be });
  ok(S.streak('2026-10-27') === 7 && S.freeze('2026-10-27').have === 1, 'freeze: the 7th day of a streak earns one');
  ok(S.streak('2026-10-28') === 7 && S.freeze('2026-10-28').have === 1, 'freeze: the day after, the streak stands (yesterday played) and nothing is spent');
  ok(S.streak('2026-10-29') === 7 && S.freeze('2026-10-29').have === 0 && S.freeze('2026-10-29').covered.includes('2026-10-28'), 'freeze: a missed day (10-28) is covered by itself, the streak stays 7 (a covered day adds nothing)');
  ok(S.streak('2026-10-29') === 7 && S.freeze('2026-10-29').have === 0, 'freeze: reading the streak again spends nothing more');
  ok(S.streak('2026-10-30') === 0 && S.freeze('2026-10-30').have === 0, 'freeze: a second missed day with no freeze left ends the streak'); }
{ const run = days('2026-10-01', 14), be = device('sixes', run), S = M.localStore({ game: 'sixes', backend: be });
  ok(S.freeze('2026-10-14').have === 2, 'freeze: 14 days earn two'); }
{ const run = days('2026-10-01', 21), be = device('sixes', run), S = M.localStore({ game: 'sixes', backend: be });
  ok(S.freeze('2026-10-21').have === 2 && S.freeze('2026-10-21').earned.length === 3, 'freeze: at most 2 are held (21 days earn three, two are kept)');
  ok(S.streak('2026-10-24') === 21 && S.freeze('2026-10-24').have === 0 && ['2026-10-22', '2026-10-23'].every(d => S.freeze('2026-10-24').covered.includes(d)), 'freeze: two missed days use both freezes and the streak stays 21'); }
{ const run = days('2026-10-01', 7), be = device('smash', run), S = M.localStore({ game: 'smash', backend: be });
  ok(S.streak('2026-10-12') === 0 && S.freeze('2026-10-12').have === 1, 'freeze: a gap longer than the freezes held ends the streak and spends nothing'); }
{ const be = device('smash', days('2026-10-01', 7).concat(['2026-10-09'])), S = M.localStore({ game: 'smash', backend: be }); // played on the 9th after missing the 8th
  ok(S.streak('2026-10-09') === 8 && S.freeze('2026-10-09').covered.includes('2026-10-08'), 'freeze: the day back, the missed day is covered and the new day adds on (8)'); }
{ const be = device('smash', ['2026-10-05']), S = M.localStore({ game: 'smash', backend: be }); be('mms.freeze.smash', JSON.stringify({ have: 2, covered: [], earned: [] }));
  ok(S.streak('2026-10-07') === 1 && S.freeze('2026-10-07').have === 1 && S.freeze('2026-10-07').covered.includes('2026-10-06'), 'freeze: a freeze held from before keeps a one-day streak over a missed day');
  const be2 = device('smash', []), S2 = M.localStore({ game: 'smash', backend: be2 }); be2('mms.freeze.smash', JSON.stringify({ have: 2, covered: [], earned: [] }));
  ok(S2.streak('2026-10-07') === 0 && S2.freeze('2026-10-07').have === 2, 'freeze: with no streak, nothing is spent'); }
{ const be = device('smash', days('2026-10-21', 7)); be('mms.daily.sixes', JSON.stringify({ '2026-10-29': { key: '2026-10-29' } })); be('mms.migrated.sixes', '2026-10-20');
  const S = M.localStore({ game: 'smash', backend: be }); S.streak('2026-10-29');
  ok(M.studioStreak(be, '2026-10-29') === 8, 'freeze: the MM Studios streak counts a day a game\'s freeze kept (7 Smash days, the 28th kept, Sixes on the 29th)'); }
{ const be = device('smash', days('2026-10-21', 7)), st = M.localStore({ game: 'smash', backend: be }).stats('2026-10-29');
  ok(st.current === 7, 'freeze: the stats screen shows the kept streak too'); }

// ---- the daily goals ----
{ const be = M.memoryBackend(), day = '2026-11-03', T = M.goals.today(be, day);
  ok(T.length === 3 && new Set(T.map(g => g.game)).size === 3 && T.every(g => g.n === 0 && !g.done), 'goals: three a day, one from each game, none done');
  ok(JSON.stringify(M.goals.today(M.memoryBackend(), day).map(g => g.id)) === JSON.stringify(T.map(g => g.id)), 'goals: the same three for every player that day');
  const week = days('2026-11-02', 7).map(d => M.goals.today(be, d).map(g => g.id).join()); ok(new Set(week).size >= 4, `goals: they change from day to day (${new Set(week).size} different sets in a week)`);
  ok(G.list().every(g => g.goals.every(x => x.id && x.text && x.kind && x.need > 0)) && new Set(G.list().flatMap(g => g.goals.map(x => x.id))).size === G.list().reduce((a, g) => a + g.goals.length, 0), 'goals: every goal has an id, words, a kind and a target; no id twice');
  // a day whose Sixes goal counts sixes; note() adds up, finishes once and pays once
  let d6 = null; for (let i = 0; i < 60 && !d6; i++) { const d = M.addDays('2026-11-03', i); if (M.goals.today(be, d).some(g => g.id === 'sx_six2')) d6 = d; }
  ok(!!d6, 'goals: the six goal comes up within 60 days (' + d6 + ')');
  ok(M.goals.note(be, 'sixes', 'six', 1, d6).length === 0 && M.goals.today(be, d6).find(g => g.id === 'sx_six2').n === 1, 'goals: one six is 1 of 2');
  const done = M.goals.note(be, 'sixes', 'six', 1, d6); ok(done.length === 1 && done[0].pts === 30 && M.xp.total(be) === 30 && M.goals.today(be, d6).find(g => g.id === 'sx_six2').done, 'goals: the second six finishes it and gives 30 experience points');
  ok(M.goals.note(be, 'sixes', 'six', 3, d6).length === 0 && M.xp.total(be) === 30, 'goals: a finished goal pays once');
  ok(M.goals.note(be, 'smash', 'six', 1, d6).length === 0 && M.goals.note(be, 'sixes', 'four', 9, d6).every(g => g.id !== 'sx_six2'), 'goals: another game or another kind does not count toward it');
  ok(M.goals.today(be, M.addDays(d6, 1)).every(g => !g.done && g.n === 0), 'goals: the next day starts fresh at 00:00 UTC');
  // a max goal: the best single innings counts
  let dr = null; for (let i = 0; i < 90 && !dr; i++) { const d = M.addDays('2026-11-03', i); if (M.goals.today(be, d).some(g => g.id === 'sx_runs20')) dr = d; }
  M.goals.note(be, 'sixes', 'innings', 12, dr); M.goals.note(be, 'sixes', 'innings', 15, dr);
  ok(M.goals.today(be, dr).find(g => g.id === 'sx_runs20').n === 15 && !M.goals.today(be, dr).find(g => g.id === 'sx_runs20').done && M.goals.note(be, 'sixes', 'innings', 21, dr).length === 1, 'goals: "Score 20 in one innings" takes the best innings (12, 15 are not enough; 21 is)');
  ok(M.goals.asAwards(done)[0].chip === 'Goal' && /30 experience points/.test(M.goals.asAwards(done)[0].text), 'goals: a finished goal is a "Goal" row on the result card');
  const words = G.list().flatMap(g => g.goals.map(x => x.text)).join(' ');
  ok(!/[–—]|!|\b(bets?|odds|wagers?|gambl\w*|jackpots?|stakes?)\b/i.test(words), 'goals: the words have no dashes, exclamation marks or gambling words'); }

// ---- the archive ----
{ const A = M.archive, T = '2026-11-03';
  const list = A.days('smash', T, 30); ok(list.length === 14 && list[0].key === '2026-11-02' && list[list.length - 1].key === '2026-10-20' && list[list.length - 1].no === 1, 'archive: Smash lists yesterday back to Daily #1 (2026-10-20), newest first');
  ok(A.days('sixes', T, 5).length === 5, 'archive: at most n days');
  ok(A.valid('smash', '2026-10-25', T) === '2026-10-25' && !A.valid('smash', T, T) && !A.valid('smash', '2026-10-19', T) && !A.valid('smash', 'yesterday', T) && !A.valid('smash', '2026-11-09', T), 'archive: a past day from the launch counts; today, the future, before the launch and a bad date do not');
  ok(A.fromLink('sixes', { search: '?day=2026-10-25' }) === '2026-10-25' && A.fromLink('sixes', { search: '?day=2027-01-01' }) === null && A.fromLink('sixes', { search: '' }) === null, 'archive: a ?day= link opens a past day, and only a past day');
  const conn = { social: { activeChallenge: () => ({ game: 'smash', day: '2026-10-22' }) } };
  ok(A.past('smash', conn, '2026-10-30') === '2026-10-30' && A.past('smash', conn) === '2026-10-22' && A.past('smash', null) === null, 'archive: the day asked for first, else a challenge taken for an earlier day'); }

// ---- open today, and the rule ----
{ const be = M.memoryBackend(), T = '2026-11-03'; be('mms.daily.sixes', JSON.stringify({ [T]: { key: T } }));
  ok(M.openToday(be, T).map(g => g.id).join() === 'smash,swing', 'open today: the games not played today on this device'); }
{ const src = fs.readFileSync(path.join(__dirname, 'mm-studios-core.js'), 'utf8'), part = src.slice(src.indexOf('// ---- streak freeze'), src.indexOf('// ---- LocalStore')) + src.slice(src.indexOf('// ---- daily goals'), src.indexOf('// where a game lives'));
  ok(part.length > 1000 && !/\b(Sim|SmashSim)\b|\.(start|save|leave|progress)\(|submit/.test(part), 'the rule: the freeze, goals and archive code never calls a sim or the daily store'); }

console.log(`\n${pass} passed, ${fail} failed (the Daily loop)`);
process.exitCode = fail ? 1 : 0;
