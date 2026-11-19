// node api/ghost-test.js: the ghost of a chosen golfer (api/_lib/ghost.js, GET /daily/swing/ghosts and /daily/swing/ghost) and the
// matchplay words (golf-v3/match.js). End to end on a real Postgres, a database of its own for each run (tools/testdb.js;
// TEST_DATABASE_URL overrides). One round goes through the real start and submit, so the server's replay verifies it.
const TDB = require('../tools/testdb.js')('mmstudios_ghost');
const M = require('../core/mm-studios-core.js');
const Games = require('../core/games.js');
const RU = require('../golf-v3/rules.js');
const HO = require('../golf-v3/holes.js');
const GM = require('../golf-v3/match.js');
const SWB = require('../tools/difficulty/swing.js');
const db = require('./_lib/db.js');
const { server } = require('../dev.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey(), Y = M.prevKey(T);
const throwsWith = async (fn, status, code) => { try { await fn(); return false; } catch (e) { return e.status === status && (!code || e.code === code); } };

// ---- the match words (golf-v3/match.js): no database ----
{ const s = (a, b, n = 3) => GM.state(a, b, n);
  ok(GM.standText(s([], [4, 4, 5])) === 'All square', 'match: before hole 1, all square');
  ok(GM.standText(s([3], [4, 4, 5])) === '1 up' && GM.holeText('won') === 'You won the hole', 'match: a hole won is 1 up');
  ok(GM.standText(s([5], [4, 4, 5])) === '1 down', 'match: a hole lost is 1 down');
  ok(GM.standText(s([4, 4], [4, 4, 5])) === 'All square', 'match: two halves, all square');
  ok(GM.standText(s([3, 5], [4, 4, 5])) === 'All square', 'match: won one, lost one, all square');
  const dormie = s([3, 4], [4, 4, 5]); ok(GM.standText(dormie) === '1 up with 1 to play' && !dormie.done, 'match: 1 up with 1 to play (dormie) is not decided');
  const two = s([3, 3], [4, 4, 5]); ok(two.done && two.won && GM.standText(two) === '2 up with 1 to play', 'match: 2 up with 1 to play is decided');
  ok(GM.resultText(two, 'Alba_Tross') === 'Beat Alba_Tross 2 and 1', 'match: the result "Beat Alba_Tross 2 and 1"');
  const after = s([3, 3, 9], [4, 4, 5]); ok(after.done && after.up === 2 && after.left === 1 && GM.resultText(after, 'Alba_Tross') === 'Beat Alba_Tross 2 and 1', 'match: a hole after the match is decided does not change it');
  ok(/ended after hole 2/.test(GM.cardLine(after, 'Alba_Tross')), 'match: the card says when the match ended: ' + GM.cardLine(after, 'Alba_Tross'));
  ok(GM.resultText(s([3, 4, 5], [4, 4, 5]), 'Bogey_Man') === 'Beat Bogey_Man 1 up', 'match: won on the last hole, "1 up"');
  ok(GM.resultText(s([4, 4, 6], [4, 4, 5]), 'Bogey_Man') === 'Lost to Bogey_Man 1 down', 'match: lost on the last hole, "1 down"');
  ok(GM.resultText(s([5, 5], [4, 4, 5]), 'Bogey_Man') === 'Lost to Bogey_Man 2 and 1', 'match: lost early, "2 and 1"');
  ok(GM.resultText(s([4, 4, 5], [4, 4, 5]), 'Chip_Shot') === 'Halved with Chip_Shot', 'match: all square after the last hole is a half');
  ok(GM.resultText(s([3, 4], [4, 4, 5]), 'X') === '', 'match: no result before it is decided');
  const nine = GM.state([3, 3, 3, 3, 3], [4, 4, 4, 4, 4, 4, 4, 4, 4], 9); ok(nine.done && GM.resultText(nine, 'X') === 'Beat X 5 and 4', 'match: nine holes, 5 and 4');
  ok(M.share.check(GM.resultText(two, 'Alba_Tross') + GM.cardLine(after, 'Alba_Tross')).length === 0, 'match: the words pass the copy rules (no dashes, no emoji)');
  const share = M.share.forGame('swing', { key: T, no: 1, mode: 'daily', holes: ['a', 'b', 'c'], pars: [3, 4, 5], strokes: [2, 3, 5], putts: [1, 1, 2], total: 10, par: 12, toPar: -2, puttsTotal: 4, skyLabel: '8 mph wind' }, { line: 'Beat Alba_Tross 2 and 1', url: 'https://mmstudios.games/swing/' });
  ok(share.split('\n')[3] === 'Beat Alba_Tross 2 and 1', 'share: the match line sits under the result: ' + JSON.stringify(share));
  ok(!/Beat/.test(M.share.forGame('swing', { key: T, no: 1, mode: 'daily', holes: ['a'], pars: [3], strokes: [3], putts: [1], total: 3, par: 3, toPar: 0, puttsTotal: 1 }, {})), 'share: no line, no match text'); }

// ---- the ghost shot by shot (golf-v3/match.js holes and turn; Nelson, 2026-11-19): no database ----
{ const sw = [{ before: 0, after: 1, ball: [1, 1], done: false, holed: false }, { before: 1, after: 3, ball: [2, 2], done: false, holed: false }, // shot 2 found water: a penalty
    { before: 3, after: 4, ball: [3, 3], done: true, holed: true }];
  const t = n => GM.turn(sw, n);
  ok(t(0).shown === 0 && t(0).tee && !t(0).lie, 'turn: before the golfer\'s tee shot, no ghost shot, its ball on the tee');
  ok(t(1).shown === 1 && JSON.stringify(t(1).lie) === '[1,1]', 'turn: about to play shot 2, the ghost\'s shot 1 and its ball where it lay');
  ok(t(2).shown === 2 && JSON.stringify(t(2).lie) === '[2,2]', 'turn: about to play shot 3, the ghost\'s shots 1 and 2, its ball at the drop');
  ok(t(3).shown === 2, 'turn: its penalty stroke counts (shot 3 of the ghost was its fourth stroke): still two shots shown at the golfer\'s 3');
  ok(t(4).shown === 3 && t(4).holed && !t(4).lie && !t(4).tee, 'turn: at the golfer\'s 4, the ghost holed: its ball is out of sight');
  ok(t(9).shown === 3 && t(9).holed, 'turn: after its hole is over, nothing more');
  ok(GM.turn([], 2).shown === 0 && GM.turn(null, 2).tee, 'turn: no swings on a hole');
  // a real ghost: the median golfer's round of today, replayed the game's way (ghostFrom)
  const RR = Object.assign(RU.round(T, 'daily'), { level: 'intermediate' }), P = SWB.golfer('median', 4, 'intermediate'), inputs = [];
  RR.holes.forEach((id, k) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(RR, id, st, P, k + 1), { hole: k + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(RR, id, st, e); } });
  const H3 = GM.holes(RU, RR, inputs), card = RU.recordFrom(RR, inputs).strokes;
  ok(H3.length === 3 && H3.every((h, k) => h.length && h[h.length - 1].after === card[k] && h[h.length - 1].done), 'holes: each hole\'s swings end at its card score, done: ' + card.join('-'));
  ok(H3.every(h => h.every((x, i) => x.before === (i ? h[i - 1].after : 0) && Array.isArray(x.trace) && x.trace.length > 1)), 'holes: each swing starts where the last one ended, with its flight');
  const h0 = H3[0], last = h0[h0.length - 1];
  ok(!GM.turn(h0, last.after - 1).holed && GM.turn(h0, last.after).holed === last.holed, `holes: the ghost shows holed on hole 1 only from the golfer's ${last.after} strokes`);
  // a ghost that holed out earlier: the golfer takes more shots, the ghost's line stops at its last shot and its ball is gone
  ok(GM.turn(h0, last.after + 3).shown === h0.length && !GM.turn(h0, last.after + 3).lie, 'holes: a ghost that holed earlier stays holed while the golfer plays on'); }

(async () => {
  await TDB.ready;
  await db.query('select 1');
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://localhost:${srv.address().port}/api/v1`;
  const device = () => M.connect({ base, backend: M.memoryBackend() });
  const player = async h => { const d = device(); await d.identity.ensure(); if (h) await d.identity.setHandle(h); return d; };
  const pid = d => d.identity.player().id, code = d => d.identity.player().friendCode;
  const g = Games.get('swing'), R = RU.round(T, 'daily'), holes = R.holes, pars = holes.map(id => HO.hole(id).par), par = pars.reduce((a, b) => a + b, 0);
  // a real round of today by the difficulty harness's median golfer (the replay-test pattern): the record and its input log
  const played = (seed, level = 'intermediate', key = T) => { const RR = Object.assign(RU.round(key, 'daily'), { level }), P = SWB.golfer('median', seed, level), inputs = [];
    RR.holes.forEach((id, k) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(RR, id, st, P, k + 1), { hole: k + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(RR, id, st, e); } });
    const r = RU.recordFrom(RR, inputs), ps = RR.holes.map(id => HO.hole(id).par), pp = ps.reduce((a, b) => a + b, 0);
    return { rec: { key, no: Games.today('swing', key).no, mode: 'daily', holes: RR.holes, pars: ps, strokes: r.strokes, putts: r.putts, total: r.total, par: pp, toPar: r.toPar, puttsTotal: r.putts.reduce((a, b) => a + b, 0), skyLabel: RR.sky.mph + ' mph wind', level }, inputs }; };
  // a stored attempt with a record and a log (the field-test pattern); strokes given: a made-up card with a stand-in log
  const fake = (strokes, o = {}) => { const n = strokes.length, total = strokes.reduce((a, b) => a + b, 0), pp = pars.slice(0, n).reduce((a, b) => a + b, 0);
    return { key: o.day || T, mode: 'daily', holes, pars: pars.slice(0, n), strokes, putts: strokes.map(() => 1), total, par: pp, toPar: total - pp, puttsTotal: n, level: 'intermediate', ...(o.abandoned ? { abandoned: true } : {}) }; };
  const LOG = [{ tick: 0, hole: 1, type: 'stroke', a: 0, p: 500, sx: 0, sy: 0, club: '7i', ms: 900 }];
  const put = (d, rec, status, o = {}) => db.one(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, inputs, submitted_at) values ('swing', $1, $2, $3, '', $4, $5, $6, $7, now()) returning id`,
    [o.day || T, pid(d), status, Math.round(g.rankKey(rec)), g.summary(rec), rec, o.inputs === null ? null : JSON.stringify(o.inputs || LOG)]);
  const ghosts = (d, qs) => d.request('GET', '/daily/swing/ghosts?' + qs), ghost = (d, qs) => d.request('GET', '/daily/swing/ghost?' + qs);

  // V: a real round through the real start and submit (the server replays its input log and verifies it)
  const V = await player('Alba_Tross'), real = played(3);
  { const st = await V.request('POST', '/daily/swing/start', { key: T }); ok(st.ranked, 'Alba_Tross starts the ranked Daily');
    await db.query(`update attempts set started_at = now() - interval '20 minutes' where id = $1`, [st.attemptId]); // past the registry's minimum time
    const sb = await V.request('POST', '/daily/swing/submit', { attemptId: st.attemptId, record: real.rec, inputs: real.inputs, clientVersion: 'ghost-test' });
    ok(sb.status === 'verified', `the real round is verified by the replay (${real.rec.strokes.join('-')}, ${real.rec.toPar}): ${sb.status}`); }
  // the rest of the field: B a submitted round (no replay), C left early, D flagged, E in progress, F yesterday, G no input log
  const B = await player('Bogey_Man'), C = await player('Chip_Shot'), D = await player('Duff_Daddy'), E = await player('Early_Bird'), F = await player('Fore_Score'), H = await player('Hack_Attack');
  const P = await player('Pin_High'), Q = device(); await Q.identity.ensure();
  const tv = real.rec.toPar; // B two shots worse than Alba on hole 1 and level after, so the order is fixed whatever the real round scored
  const bRec = fake([real.rec.strokes[0] + 2, real.rec.strokes[1], real.rec.strokes[2]]); await put(B, bRec, 'submitted');
  await put(C, fake([pars[0] - 2], { abandoned: true }), 'abandoned');
  await put(D, fake([pars[0] - 3, pars[1] - 2, pars[2] - 2]), 'flagged');
  await put(E, fake([pars[0] - 2, pars[1]]), 'started');
  await put(F, fake([pars[0] - 3, pars[1], pars[2]], { day: Y }), 'verified', { day: Y });
  await put(H, fake([pars[0] - 2, pars[1] - 2, pars[2] - 2]), 'verified', { inputs: null });
  await db.query('insert into friends (player_id, friend_id) values ($1, $2), ($2, $1)', [pid(P), pid(B)]);
  // a rival: Pin_High took Alba_Tross's challenge and replied (social.js rivals: since social-rivals-visible a challenge makes rivals only
  // when a reply exists)
  { const a = await db.one(`select id from attempts where player_id = $1 and game = 'swing' and day = $2`, [pid(V), T]);
    await db.query(`insert into challenges (code, game, day, player_id, attempt_id) values ('GHOST01', 'swing', $1, $2, $3)`, [T, pid(V), a.id]);
    await db.query(`insert into challenge_players (code, player_id, status) values ('GHOST01', $1, 'verified')`, [pid(P)]); }

  // the choices
  let c = await ghosts(P, 'key=' + T);
  ok(c.n === 2, 'two finished rounds today (Alba verified, Bogey submitted; not left early, flagged, in progress, yesterday or log-less): ' + c.n);
  const kinds = c.choices.map(x => `${x.kind}:${x.name}`).join();
  ok(c.choices[0].kind === 'leader' && c.choices[0].name === 'Alba_Tross' && c.choices[0].verified && c.choices[0].toPar === tv, 'the leader is Alba_Tross, verified, at ' + tv + ': ' + kinds);
  ok(c.choices.some(x => x.kind === 'friend' && x.name === 'Bogey_Man' && !x.verified), 'the friend Bogey_Man is a choice: ' + kinds);
  ok(c.choices.some(x => x.kind === 'rival' && x.name === 'Alba_Tross'), 'the rival Alba_Tross is a choice: ' + kinds);
  ok(!c.choices.some(x => x.kind === 'above'), 'no "just above" before Pin_High has a score today');
  ok(c.choices.every(x => !('inputs' in x) && !('strokes' in x) && !('friendCode' in x) && !('code' in x)), 'a choice has no input log, no hole scores and no friend code');
  ok(c.choices.every(x => /^[0-9a-f-]{36}$/.test(x.ref)), 'each choice has a ref (the round)');
  // "just above" in the field panel: after hole 1 at Bogey's score, Alba is the nearest better
  c = await ghosts(P, `key=${T}&through=1&toPar=${bRec.strokes[0] - pars[0]}`);
  const ab = c.choices.find(x => x.kind === 'above'); ok(ab && ab.name === 'Alba_Tross', 'after hole 1 at Bogey\'s score, the golfer just above is Alba_Tross: ' + JSON.stringify(ab));
  c = await ghosts(P, `key=${T}&through=1&toPar=-9`); ok(!c.choices.some(x => x.kind === 'above'), 'nobody is above a golfer who leads the field');
  // "just above" from the board: Bogey's own finished go; Alba is just above it
  c = await ghosts(B, 'key=' + T); ok((c.choices.find(x => x.kind === 'above') || {}).name === 'Alba_Tross', 'Bogey_Man has played: the golfer just above on the board is Alba_Tross');
  ok(c.choices.some(x => x.kind === 'friend' && x.me === false && x.name !== 'Bogey_Man') === false, 'Bogey_Man is not his own friend choice');
  // no token: the leader only
  const anon = await fetch(base + '/daily/swing/ghosts?key=' + T).then(x => x.json());
  ok(anon.choices.length === 1 && anon.choices[0].kind === 'leader', 'no token: the leader only');

  // one ghost, with its input log
  let gh = await ghost(P, `key=${T}&player=${c.choices.find(x => x.kind === 'above').ref}`);
  ok(gh.name === 'Alba_Tross' && gh.verified && Array.isArray(gh.inputs) && gh.inputs.length === real.inputs.length, 'by ref: Alba_Tross with her whole input log: ' + (gh.inputs || []).length);
  { const RR = Object.assign(RU.round(T, 'daily'), { level: gh.level }), r = RU.recordFrom(RR, gh.inputs); // the game's ghostFrom replays the same way
    ok(JSON.stringify(r.strokes) === JSON.stringify(real.rec.strokes) && gh.level === 'intermediate', `the log replays to her card (${r.strokes.join('-')}) at her level`); }
  gh = await ghost(P, `key=${T}&player=alba_tross`); ok(gh.name === 'Alba_Tross', 'by name, any case');
  gh = await ghost(P, `key=${T}&player=${code(B).toLowerCase()}`); ok(gh.name === 'Bogey_Man' && !gh.verified && gh.inputs.length === 1, 'by friend code: Bogey_Man, submitted');
  gh = await ghost(P, `key=${T}&pick=leader`); ok(gh.name === 'Alba_Tross', 'pick=leader');
  gh = await ghost(P, `key=${T}&pick=above&through=1&toPar=${bRec.strokes[0] - pars[0]}`); ok(gh.name === 'Alba_Tross', 'pick=above after hole 1');
  gh = await ghost(V, `key=${T}&player=Alba_Tross`); ok(gh.me === true, 'a golfer can play her own round as a ghost (marked me)');
  gh = await ghost(Q, `key=${Y}&player=Fore_Score`); ok(gh.name === 'Fore_Score' && gh.key === Y, 'an earlier day: yesterday\'s finished round (a practice round of that day)');
  // not a ghost
  for (const [who, why] of [['Chip_Shot', 'left early'], ['Duff_Daddy', 'flagged'], ['Early_Bird', 'in progress'], ['Hack_Attack', 'no input log'], ['Fore_Score', 'yesterday\'s round asked for today'], ['Nobody_Here', 'no such golfer']])
    ok(await throwsWith(() => ghost(P, `key=${T}&player=${who}`), 404, 'no_round'), `not a ghost: ${who} (${why})`);
  // bad requests
  ok(await throwsWith(() => ghost(P, `key=${T}`), 400, 'no_player'), 'no player is refused');
  ok(await throwsWith(() => ghost(P, `key=${T}&player=a b`), 400, 'bad_player'), 'a player that is not a name is refused');
  ok(await throwsWith(() => ghost(P, `key=${T}&pick=worst`), 400, 'bad_pick'), 'an unknown pick is refused');
  ok(await throwsWith(() => ghosts(P, `key=${M.addDays(T, 1)}`), 400, 'bad_key'), 'tomorrow is refused');
  ok(await throwsWith(() => ghosts(P, 'key=today'), 400, 'bad_key'), 'a key that is not a day is refused');
  ok(await throwsWith(() => ghosts(P, `key=${T}&through=4&toPar=0`), 400, 'bad_through'), 'through past the last hole is refused');
  ok(await throwsWith(() => ghosts(P, `key=${T}&through=1&toPar=x`), 400, 'bad_to_par'), 'a toPar that is not a number is refused');
  ok(await throwsWith(() => P.request('GET', '/daily/smash/ghosts?key=' + T), 404, 'no_ghost'), 'a game with no ghost has no ghosts');
  // reads only: the ranked results did not change
  const after = await db.query(`select pl.handle, a.status, a.rank_key from attempts a join players pl on pl.id = a.player_id where a.game = 'swing' order by pl.handle`);
  ok(after.find(r => r.handle === 'Alba_Tross').status === 'verified' && after.length === 7, 'the ghost reads change no result');

  srv.close(); await db.end(); await TDB.drop();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(async e => { console.error(e); try { await db.end(); await TDB.drop(); } catch (x) {} process.exit(1); });
