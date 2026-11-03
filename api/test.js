// node api/test.js: the client core against the real API and a real Postgres (a database of its own for each run,
// tools/testdb.js), end to end. TEST_DATABASE_URL overrides the database. Every run starts from empty tables.
const TDB = require('../tools/testdb.js')('mmstudios_test'); // a database of its own for this run (TEST_DATABASE_URL overrides)
process.env.ALLOWED_ORIGINS = 'https://scout-sixes.vercel.app';
const M = require('../core/mm-studios-core.js');
require('../tools/standardday.js')(M); // the Daily rules change by weekday: this test's fixed scores (a 7-4 tiebreak) play on the latest standard day
const db = require('./_lib/db.js');
const { server } = require('../dev.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey(), Y = M.prevKey(T);
const throwsWith = async (fn, status) => { try { await fn(); return false; } catch (e) { return e.status === status; } };

(async () => {
  await TDB.ready;
  await db.query('select 1'); // creates the schema
  await db.query('truncate players, attempts, clubs, club_members, friends, club_picks, club_joins cascade');
  await db.query('truncate feedback, error_reports, report_limits'); // migration 004 (core/TELEMETRY.md)
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://localhost:${srv.address().port}/api/v1`;
  const device = (be) => M.connect({ base, backend: be || M.memoryBackend() });
  const back = (id, mins) => db.query(`update attempts set started_at = now() - interval '${mins} minutes' where player_id = $1`, [id]);
  const smash = (score, o) => Object.assign({ key: T, no: M.daily('smash').pick(T).no, opp: 'steffi', oppName: 'Steffi Grass', surface: 'grass', surfaceLabel: 'Grass',
    won: score[0] > score[1], score, helper: 'Off', stats: { errors: 3 } }, o || {});
  // a point log (0 = your point) with the right counts that ends with the winner's point
  const tb = (a, b) => { const w = a > b ? 0 : 1, log = []; let x = a - (w === 0 ? 1 : 0), y = b - (w === 1 ? 1 : 0); while (x || y) { if (x && (log.length % 2 === 0 || !y)) { log.push(0); x--; } else { log.push(1); y--; } } log.push(w); return log; };
  const rec = (a, b, o) => smash([a, b], Object.assign({ log: tb(a, b) }, o || {}));

  // ---- health and identity ----
  const h = await (await fetch(base + '/health')).json();
  ok(h.ok && h.today === T && h.games.join() === M.Games.list().map(g => g.id).join(), `health: today ${h.today}, games ${h.games.join(', ')}`);
  const A = device(), pA = await A.identity.ensure();
  ok(pA && pA.id && pA.token && pA.friendCode.length === 8 && !pA.handle, 'a new device gets an anonymous player with a friend code and no handle');
  ok(A.identity.name().startsWith('Guest '), 'a player with no handle shows as Guest: ' + A.identity.name());
  ok((await A.identity.setHandle('Ace_Rabbit')).handle === 'Ace_Rabbit', 'a player sets a handle');
  const B = device(); await B.identity.ensure();
  ok(await throwsWith(() => B.identity.setHandle('ace_rabbit'), 409), 'handles are unique ignoring case');
  ok(await throwsWith(() => B.identity.setHandle('MagicMarkets_Fan'), 400), 'brand names are reserved');
  ok(await throwsWith(() => B.identity.setHandle('Steffi_Grass'), 400), 'game cast names are reserved');
  ok(await throwsWith(() => B.identity.setHandle('no spaces!'), 400), 'handles take letters, numbers and _ only');
  await B.identity.setHandle('Baseliner');

  // ---- the ranked daily: first started counts ----
  const SA = M.serverStore({ game: 'smash', conn: A });
  const s1 = await SA.start(T), s2 = await A.request('POST', '/daily/smash/start', { key: T }); // a second start (another tab) is practice
  ok(s1.ranked && s1.online && !s2.ranked && s2.reason === 'already_started', 'the first start is ranked; a second start is practice (already_started)');
  SA.progress(rec(3, 2, { won: false, score: [3, 2] })); await new Promise(r => setTimeout(r, 150));
  const live = await db.one(`select summary, status from attempts where player_id = $1`, [pA.id]);
  ok(live.status === 'started' && /Left early at 3-2/.test(live.summary), 'progress keeps the result as it stands if the player leaves: ' + live.summary);
  await back(pA.id, 3);
  await SA.save(rec(7, 4)); const rA = await SA.result(T);
  ok(rA && rA.status === 'submitted' && rA.rank === 1 && rA.total === 1, `A's 7-4 goes on the board: rank ${rA && rA.rank} of ${rA && rA.total}`);
  ok(M.share.percentileLine(rA) === 'First on the board today.', 'percentile line for the first player: ' + M.share.percentileLine(rA));
  await SA.save(rec(7, 0)); ok(SA.record(T).score.join('-') === '7-4', 'a practice replay never replaces the ranked result');

  const SB = M.serverStore({ game: 'smash', conn: B }); await SB.start(T); await back((B.identity.player()).id, 3);
  await SB.save(rec(7, 5)); const rB = await SB.result(T);
  ok(rB.rank === 2 && rB.total === 2 && rB.percentile === 0, `B's 7-5 ranks 2 of 2 and beats 0%`);
  const C = device(); await C.identity.ensure(); await C.identity.setHandle('Coached'); const SC = M.serverStore({ game: 'smash', conn: C });
  await SC.start(T); await back(C.identity.player().id, 3); await SC.save(rec(9, 7, { helper: 'Coach' })); const rC = await SC.result(T);
  ok(rC.division === 'assisted' && rC.rank === 1 && rC.total === 1, 'a Coach-helper result ranks on the Assisted board, not the Pro board');
  const D = device(); await D.identity.ensure(); const SD = M.serverStore({ game: 'smash', conn: D });
  await SD.start(T); await SD.save(rec(7, 1, { log: [0, 0, 0] })); const rD = await SD.result(T);
  ok(rD.status === 'flagged' && rD.counted === false, 'a score that does not match its point log, finished too fast, is flagged and kept off the board');
  ok(M.share.percentileLine(rD).includes('under review'), 'the flagged player sees: ' + M.share.percentileLine(rD));

  // ---- abandon after 30 minutes ----
  const E = device(); await E.identity.ensure(); await E.identity.setHandle('Leaver'); const SE = M.serverStore({ game: 'smash', conn: E });
  await SE.start(T); SE.progress(rec(2, 5, { won: false, score: [2, 5] })); await new Promise(r => setTimeout(r, 150)); await back(E.identity.player().id, 31);
  const bPro = await A.social.board('smash');
  ok(bPro.division === 'pro' && bPro.rows.map(r => r.name).join() === 'Ace_Rabbit,Baseliner,Leaver', 'Today (Pro): ' + bPro.rows.map(r => `${r.rank}. ${r.name} ${r.summary}`).join(' | '));
  ok(bPro.rows[2].summary === 'Left early at 2-5', 'an attempt left open 30 minutes closes as it stood');
  ok(bPro.me && bPro.me.name === 'Ace_Rabbit' && bPro.me.percentile === 100, 'the board marks your own row and your percentile');
  const bAs = await A.social.board('smash', { division: 'assisted' }); ok(bAs.rows.length === 1 && bAs.rows[0].name === 'Coached', 'Today (Assisted) shows only assisted results');

  // ---- leaving a ranked go ends it at once (decided 2026-10-22) ----
  const L = device(); await L.identity.ensure(); await L.identity.setHandle('Reloader');
  const SL = M.serverStore({ game: 'smash', conn: L }); await SL.start(T); SL.progress(rec(1, 3, { won: false, score: [1, 3] })); await new Promise(r => setTimeout(r, 150));
  const SL2 = M.serverStore({ game: 'smash', conn: L }); // a new page after a reload
  SL2.leave(T); const rL = await SL2.result(T);
  ok(rL && rL.status === 'abandoned' && rL.total >= 4, `leaving ends the go at once on the server: ${rL && rL.status}, rank ${rL && rL.rank} of ${rL && rL.total}`);
  const bL = await A.social.board('smash'); ok(bL.rows.some(r => r.name === 'Reloader' && r.summary === 'Left early at 1-3'), 'the board shows the left go right away: Left early at 1-3');
  ok((await L.request('POST', '/daily/smash/leave', { key: T })).reason === 'not_live', 'leaving twice changes nothing');

  // ---- offline play, then the outbox ----
  const beF = M.memoryBackend(), Fdown = M.connect({ base: 'http://localhost:9/api/v1', backend: beF, timeoutMs: 500 });
  const Fp = await M.connect({ base, backend: beF }).identity.ensure();
  const SF = M.serverStore({ game: 'smash', conn: Fdown }); const sf = await SF.start(T);
  ok(sf.ranked && !sf.online, 'offline: the daily still starts as ranked on the device');
  await SF.save(rec(7, 3)); ok((await SF.result(T)) === null && JSON.parse(beF('mms.outbox')).length === 1, 'offline: the result waits in the outbox');
  const SF2 = M.serverStore({ game: 'smash', conn: M.connect({ base, backend: beF }) }); await SF2.flush();
  const rowF = await db.one('select status, offline from attempts where player_id = $1', [Fp.id]);
  ok(rowF.status === 'submitted' && rowF.offline && JSON.parse(beF('mms.outbox')).length === 0, 'back online: the outbox sends the result, marked offline');

  // ---- friends and clubs ----
  const hist = { replaceState(a, b, u) { hist.url = u; } };
  const got = await B.social.acceptLinks({ href: 'https://x.test' + A.social.link('/smash/') }, hist);
  ok(got.friend && got.friend.name === 'Ace_Rabbit' && hist.url === '/smash/', 'opening a friend link adds the friend and cleans the address');
  const fr = await A.social.friends(); ok(fr.friends.map(f => f.name).join() === 'Baseliner', 'friends work both ways: A sees B');
  const bF = await A.social.board('smash', { scope: 'friends' }); ok(bF.rows.map(r => r.name).join() === 'Ace_Rabbit,Baseliner', 'the Friends board shows you and your friends');
  const club = await A.social.createClub('Tuesday Hitters'); ok(/^[A-Z2-9]{6}$/.test(club.code), 'a club gets a 6-character code: ' + club.code);
  await E.social.joinClub(club.code.toLowerCase());
  const bClub = await A.social.board('smash', { scope: 'club', club: club.code }); ok(bClub.rows.map(r => r.name).join() === 'Ace_Rabbit,Leaver', 'the Club board shows its members');
  ok(await throwsWith(() => A.social.createClub('fuck this'), 400), 'club names go through the word check');
  const viaLink = await C.social.acceptLinks({ href: 'https://x.test/?club=' + club.code }, hist); ok(viaLink.club && viaLink.club.members === 3, 'a club link joins the club');

  // ---- Sixes uses the same platform ----
  const XA = M.serverStore({ game: 'sixes', conn: A }); await XA.start(T); await back(pA.id, 3);
  const six = { key: T, no: M.daily('sixes').pick(T).no, runs: 23, wkts: 1, balls: 12, venueLabel: 'Lords', log: [4, 6, 0, 1, 'W', 6, 0, 2, 0, 4, 0, 0] };
  await XA.save(six); const rX = await XA.result(T); ok(rX.status === 'submitted', 'a Sixes Daily Field result goes on the Sixes board');
  ok(M.share.forGame('sixes', six, { result: rX }).split('\n')[2] === '23 for 1 off 12 balls', 'Sixes share text:\n' + M.share.forGame('sixes', six, { result: rX }));
  ok(M.share.forGame('smash', rec(7, 4), { result: rB }).includes('Won 7-4 \u00B7 helper Off'), 'Smash share text:\n' + M.share.forGame('smash', rec(7, 4), { result: { total: 3, percentile: 50 } }));

  // ---- Scout Swing (swing): the ranked Daily Round through the harness, verified by api/_lib/replay/swing.js ----
  { const { playRound } = require('./replay-test.js'), honest = playRound(T, 'daily');
    const V = device(); await V.identity.ensure(); await V.identity.setHandle('Swinger');
    const SV = M.serverStore({ game: 'swing', conn: V }), st = await SV.start(T); await back(V.identity.player().id, 10);
    ok(st.ranked && st.online, 'Scout Swing: the first go of the day starts ranked on the server');
    const part = Object.assign({}, honest.rec, { holes: honest.rec.holes.slice(0, 1), pars: honest.rec.pars.slice(0, 1), strokes: honest.rec.strokes.slice(0, 1), putts: honest.rec.putts.slice(0, 1), total: honest.rec.strokes[0], puttsTotal: honest.rec.putts[0] });
    const pr = await V.request('POST', '/daily/swing/progress', { attemptId: (await db.one('select id from attempts where player_id = $1', [V.identity.player().id])).id, record: part }); ok(pr.ok, 'Scout Swing: a one-hole progress record is accepted');
    await SV.save(honest.rec, { inputs: honest.inputs, clientVersion: 'test' }); const rv = await SV.result(T);
    const row = await db.one('select status, checks from attempts where player_id = $1', [V.identity.player().id]);
    ok(rv && rv.status === 'verified' && row.checks.replay.matched, `Scout Swing: an honest Daily Round is verified by the replay (${honest.rec.strokes.join('-')}, ${row.checks.replay.cpuMs} ms of CPU)`);
    const bv = await V.social.board('swing', { division: rv.division }); ok(bv.rows.some(r => r.name === 'Swinger' && r.verified), 'Scout Swing: the board marks the verified row');
    const X = device(); await X.identity.ensure(); const SX = M.serverStore({ game: 'swing', conn: X }); await SX.start(T); await back(X.identity.player().id, 10);
    const bad = Object.assign({}, honest.rec, { strokes: honest.rec.strokes.map((s, i) => i ? s : Math.max(1, s - 1)) }); bad.total = bad.strokes.reduce((a, b) => a + b, 0); bad.toPar = bad.total - bad.par;
    await SX.save(bad, { inputs: honest.inputs, clientVersion: 'test' }); const rx = await SX.result(T);
    ok(bad.total !== honest.rec.total && rx && rx.status === 'flagged', 'Scout Swing: an edited scorecard is flagged by the replay'); }

  // ---- the replay check: a real Daily Tiebreak and its input log (api/replay-test.js plays it like smash/game.js) ----
  { const { playDaily } = require('./replay-test.js'), honest = playDaily(T);
    const V = device(); await V.identity.ensure(); await V.identity.setHandle('Replayed');
    const SV = M.serverStore({ game: 'smash', conn: V }); await SV.start(T); await back(V.identity.player().id, 10);
    await SV.save(honest.rec, { inputs: honest.inputs, clientVersion: 'test' }); const rv = await SV.result(T);
    const row = await db.one('select status, checks from attempts where player_id = $1', [V.identity.player().id]);
    ok(rv.status === 'verified' && row.checks.replay.matched, `an honest daily is verified by the replay (${honest.rec.score.join('-')}, ${row.checks.replay.cpuMs} ms of CPU)`);
    const bv = await V.social.board('smash', { division: rv.division }); ok(bv.rows.some(r => r.name === 'Replayed' && r.verified), 'the board marks the verified row');
    const X = device(); await X.identity.ensure(); await X.identity.setHandle('Edited');
    const SX = M.serverStore({ game: 'smash', conn: X }); await SX.start(T); await back(X.identity.player().id, 10);
    const forged = JSON.parse(JSON.stringify(honest.rec)), o = honest.rec.score[1]; forged.won = true; forged.score = [7, honest.rec.won && o <= 5 ? (o ? o - 1 : 1) : Math.min(5, o)]; // never the honest score (an honest 7-0 was forged as 7-0) forged.log = forged.score[0] === 7 ? [...Array(forged.score[1]).fill(1), ...Array(7).fill(0)] : forged.log;
    await SX.save(forged, { inputs: honest.inputs }); const rx = await SX.result(T);
    const rowX = await db.one('select status, checks from attempts where player_id = $1', [X.identity.player().id]);
    ok(rx.status === 'flagged' && rowX.checks.problems.some(p => /does not match the replay/.test(p)), 'an edited score with a real log is flagged: ' + rowX.checks.problems.find(p => /replay/.test(p)));
    const bx = await V.social.board('smash', { division: rx.division }); ok(!bx.rows.some(r => r.name === 'Edited'), 'a flagged result stays off the board'); }

  // ---- open clubs: a daily top ten per community on the approved list (CLUBS.md) ----
  { const words = require('./_lib/words.js'), CL = M.clubs.LIST;
    ok(CL.every(c => M.clubs.SLUG.test(c.slug) && c.name === 'r/' + c.name.slice(2) && c.slug === 'r-' + c.name.slice(2).toLowerCase() && ['cricket', 'tennis', 'games'].includes(c.sport)) && new Set(CL.map(c => c.slug)).size === CL.length,
      `the club list: ${CL.length} clubs, each slug is r- plus the subreddit name in lower case, no repeats`);
    const badNames = CL.filter(c => words.handleProblem(c.slug.slice(2)) || words.textProblem(c.name)); ok(!badNames.length, 'no club on the list has a blocked, brand or reserved word' + (badNames.length ? ': ' + badNames.map(c => c.slug).join(', ') : ''));
    const anon = await (await fetch(base + '/open-clubs')).json();
    ok(anon.max === 3 && anon.clubs.length === CL.length && anon.mine === null && anon.clubs.every(c => c.members === 0), 'GET /open-clubs lists every club with its member count, and no "mine" without a token');

    const P1 = device(); await P1.identity.ensure(); await P1.identity.setHandle('Cover_Drive');
    const j1 = await P1.social.joinOpen('r-Cricket'); ok(j1.slug === 'r-cricket' && j1.name === 'r/Cricket' && j1.members === 1 && j1.mine.join() === 'r-cricket', 'a player joins r/Cricket from the picker (the slug ignores case)');
    ok(P1.social.myClubs().join() === 'r-cricket', 'the device keeps a copy of the player\'s clubs');
    const j1b = await P1.social.joinOpen('r-cricket'); ok(j1b.mine.length === 1, 'joining a club you are in changes nothing');
    ok(await throwsWith(() => P1.social.joinOpen('r-politics'), 404) && await throwsWith(() => P1.request('POST', '/open-clubs/ABC234', {}), 404), 'a club that is not on the list is a 404 (no free text)');
    await P1.social.joinOpen('r-tennis'); await P1.social.joinOpen('r-webgames');
    let full = null; try { await P1.social.joinOpen('r-10s'); } catch (e) { full = e; }
    ok(full && full.status === 409 && full.code === 'too_many_clubs', 'a fourth club is refused: ' + (full && full.message));
    const lv = await P1.social.leaveOpen('r-webgames'); ok(lv.mine.join() === 'r-cricket,r-tennis' && P1.social.myClubs().join() === 'r-cricket,r-tennis', 'leave club: the player has 2 clubs, on the server and on the device');
    ok((await P1.social.openClubs()).mine.join() === 'r-cricket,r-tennis', 'GET /open-clubs with a token lists the player\'s clubs');
    const anonNoAuth = await throwsWith(() => device().request('POST', '/open-clubs/r-cricket', {}, { anon: true }), 401); ok(anonNoAuth, 'joining needs a player token');

    // the rate limit: 6 joins in 24 hours; leaving is never limited
    const R = device(); await R.identity.ensure();
    for (const s of ['r-cricket', 'r-tennis', 'r-10s']) await R.social.joinOpen(s);
    for (const s of ['r-cricket', 'r-tennis', 'r-10s']) await R.social.leaveOpen(s);
    for (const s of ['r-ipl', 'r-englandcricket', 'r-indiedev']) await R.social.joinOpen(s);
    await R.social.leaveOpen('r-ipl'); let slow = null; try { await R.social.joinOpen('r-cricket'); } catch (e) { slow = e; }
    ok(slow && slow.status === 429 && slow.code === 'slow_down', 'the seventh join in 24 hours is refused: ' + (slow && slow.message));
    await db.query(`update club_joins set at = now() - interval '25 hours' where player_id = $1`, [R.identity.player().id]);
    ok((await R.social.joinOpen('r-cricket')).mine.includes('r-cricket'), 'a day later the player can join again');

    // club links
    const hist = { replaceState(a, b, u) { hist.url = u; } };
    const N = device(); const gotL = await N.social.acceptLinks({ href: 'https://mmstudios.games/sixes/?club=r-cricket' }, hist);
    const via = await db.one('select via from club_picks where player_id = $1', [N.identity.player().id]);
    ok(gotL.openClub && gotL.openClub.name === 'r/Cricket' && via.via === 'link' && hist.url === '/sixes/', 'a club link makes a new player, joins r/Cricket (via link) and cleans the address');
    const gotFull = await P1.social.acceptLinks({ href: 'https://mmstudios.games/sixes/?club=r-10s' }, hist); // the third club
    const gotFull2 = await P1.social.acceptLinks({ href: 'https://mmstudios.games/sixes/?club=r-ipl' }, hist);
    ok(gotFull.openClub && gotFull2.openClubFull && gotFull2.openClubFull.slug === 'r-ipl' && !gotFull2.clubError && P1.social.myClubs().join() === 'r-cricket,r-tennis,r-10s', 'a club link with 3 clubs already offers a swap and changes nothing');
    await P1.social.leaveOpen('r-10s');
    const junk = await N.social.acceptLinks({ href: 'https://mmstudios.games/sixes/?club=r-notonlist' }, hist);
    ok(!junk.openClub && !junk.club && !junk.clubError && hist.url === '/sixes/', 'a club link that is not on the list does nothing');

    // the club board: verified results only, the top ten, your row, the counts
    const div = 'pro', mk = async (h, rk, status, o) => { const d = device(); await d.identity.ensure(); await d.identity.setHandle(h); await d.social.joinOpen((o && o.club) || 'r-tennis');
      await db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, submitted_at) values ('smash', $1, $2, $3, $4, $5, $6, now())`, [T, d.identity.player().id, status, (o && o.division) || div, rk, 'Won 7-' + (rk % 7)]); return d; };
    const crowd = []; for (let i = 0; i < 12; i++) crowd.push(await mk('Club_' + String.fromCharCode(65 + i), 1000000 + (12 - i) * 1000, 'verified'));
    await mk('Unchecked', 9999999, 'submitted'); await mk('Flagged_One', 9999998, 'flagged'); await mk('Left_Early', 9999997, 'abandoned'); await mk('Assisted_Ace', 9999996, 'verified', { division: 'assisted' });
    await mk('Cricket_Only', 9999995, 'verified', { club: 'r-cricket' });
    const cb = await crowd[11].social.board('smash', { scope: 'open', club: 'r-tennis', division: div });
    ok(cb.rows.length === 10 && cb.rows[0].name === 'Club_A' && cb.rows.every(r => r.verified), 'the r/tennis board shows the top ten, all verified: ' + cb.rows.slice(0, 3).map(r => `${r.rank}. ${r.name}`).join(', ') + ' ...');
    ok(!cb.rows.some(r => /Unchecked|Flagged_One|Left_Early|Assisted_Ace|Cricket_Only/.test(r.name)), 'an unverified, flagged, left-early, other-division or other-club result stays off the club board');
    ok(cb.total === 12 && cb.members === 17 && cb.name === 'r/tennis', `the counts: ${cb.total} played today (verified), ${cb.members} members`);
    ok(cb.me && cb.me.rank === 12 && cb.near.some(r => r.me), 'a player outside the top ten sees their own row and rank: ' + (cb.me && cb.me.rank));
    ok(await throwsWith(() => crowd[0].social.board('smash', { scope: 'open', club: 'r-nope' }), 404), 'a board for a club not on the list is a 404');
    const sum = await crowd[1].social.clubBoards('smash');
    ok(sum.clubs.length === 1 && sum.clubs[0].slug === 'r-tennis' && sum.clubs[0].me.rank === 2 && sum.clubs[0].rows.length === 3 && sum.clubs[0].total === 12 && sum.clubs[0].members === 17,
      'GET /boards/smash/clubs: each of your clubs with your rank, the top three and the counts');

    // a verified daily: the answer carries its club ranks, and the share text says so
    const { playDaily } = require('./replay-test.js'), honest = playDaily(T);
    const W = device(); await W.identity.ensure(); await W.identity.setHandle('Tennis_Fan'); await W.social.joinOpen('r-tennis'); await W.social.joinOpen('r-10s');
    const SW = M.serverStore({ game: 'smash', conn: W }); await SW.start(T); await back(W.identity.player().id, 10);
    await SW.save(honest.rec, { inputs: honest.inputs, clientVersion: 'test' }); const rw = await SW.result(T);
    const tennis = rw.clubs.find(c => c.slug === 'r-tennis'), ten = rw.clubs.find(c => c.slug === 'r-10s');
    const above = (await db.one(`select count(*)::int as n from attempts a join club_picks p on p.player_id = a.player_id and p.slug = 'r-tennis' where a.game = 'smash' and a.day = $1 and a.division = $2 and a.status = 'verified' and a.rank_key > $3`, [T, rw.division, (await db.one('select rank_key from attempts where player_id = $1', [W.identity.player().id])).rank_key])).n;
    ok(rw.status === 'verified' && tennis && tennis.rank === above + 1 && tennis.total >= 1 && ten && ten.rank === 1 && ten.total === 1, `the verified answer has the club ranks: r/tennis ${tennis && tennis.rank} of ${tennis && tennis.total}, r/10s ${ten && ten.rank} of ${ten && ten.total}`);
    const txt = M.share.forGame('smash', honest.rec, { result: rw, url: W.social.link('https://mmstudios.games/smash/', { club: 'r-tennis' }) });
    const best = M.clubs.best(rw);
    ok(best ? txt.split('\n')[3] === M.clubs.line(best) && /in r\/tennis today$/.test(txt.split('\n')[3]) : !/ today$/m.test(txt), 'the share text has the club line when it ranks in a club of 2 or more:\n' + txt);
    ok(/[?&]club=r-tennis(&|$)/.test(txt.split('\n').pop()), 'the share link carries the club');
    const SU = M.serverStore({ game: 'smash', conn: P1 }); await SU.start(T); await back(P1.identity.player().id, 3); await SU.save(rec(7, 2)); const ru = await SU.result(T);
    ok(ru.status === 'submitted' && ru.clubs.length === 0 && !/ today$/m.test(M.share.forGame('smash', rec(7, 2), { result: ru })), 'an unverified result has no club ranks and no club line');
    ok((await W.social.me()).openClubs.join() === 'r-tennis,r-10s', 'the overview lists the open clubs');

    // a slug taken off the list stops counting; deleting the player deletes the clubs
    await db.query(`insert into club_picks (player_id, slug) values ($1, 'r-retired')`, [W.identity.player().id]);
    ok((await W.social.openClubs()).mine.join() === 'r-tennis,r-10s', 'a club taken off the list no longer shows for its members');
    const wid = W.identity.player().id; await W.identity.remove();
    const left = await db.one('select (select count(*) from club_picks where player_id = $1)::int as p, (select count(*) from club_joins where player_id = $1)::int as j', [wid]);
    ok(left.p === 0 && left.j === 0, 'delete my player removes the club picks and the join log'); }

  // ---- the week and the player's overview ----
  const wk = await A.social.week({ game: 'all' }); ok(wk.rows[0].name === 'Ace_Rabbit' && wk.rows[0].points > 100 && wk.rows[0].points <= 200 && wk.max === M.Games.list().length * 700, `MM Studios week: ${wk.rows.map(r => `${r.name} ${r.points}`).join(', ')} (max ${wk.max})`);
  await db.query(`insert into attempts (game, day, player_id, status, rank_key, summary) values ('smash', $2, $1, 'submitted', 1, 'x'), ('sixes', $3, $1, 'submitted', 1, 'x')`, [pA.id, Y, M.prevKey(Y)]);
  const ov = await A.social.me();
  ok(ov.games.smash.streak === 2 && ov.games.sixes.streak === 1 && ov.studioStreak === 3, `streaks from the server: Smash ${ov.games.smash.streak}, Sixes ${ov.games.sixes.streak}, MM Studios ${ov.studioStreak}`);
  ok(ov.clubs.length === 1 && ov.friends === 1 && ov.games.smash.today.status === 'submitted', 'the overview lists clubs, friends and today per game');

  // ---- recovery, another device, delete ----
  const code = await A.identity.recoveryCode(); ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code), 'a recovery code looks like ' + code.replace(/[A-Z2-9]/g, 'X'));
  const A2 = device(), p2 = await A2.identity.recover(code.toLowerCase());
  ok(p2.id === pA.id && p2.handle === 'Ace_Rabbit', 'the code moves the player to a new device');
  ok(await throwsWith(() => A.social.me(), 401), 'the old device token stops working');
  const SA2 = M.serverStore({ game: 'smash', conn: A2 }); await SA2.sync(T); ok(SA2.record(T) && SA2.record(T).score.join('-') === '7-4', "the new device brings down today's result");
  await D.identity.remove(); ok((await db.query('select 1 from players where id = $1', [pA.id])).length === 1 && D.identity.player() === null, 'a player deletes themself (and only themself)');

  // ---- feedback and error reports (core/TELEMETRY.md, api/_lib/reports.js) ----
  { const TM = require('../core/mm-studios-telemetry.js'), post = (path, body, h) => fetch(base + path, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, h || {}), body: typeof body === 'string' ? body : JSON.stringify(body) });
    const ip = n => ({ 'x-forwarded-for': `203.0.113.${n}, 10.0.0.1` });
    const FB = device(); await FB.identity.ensure(); const fbId = FB.identity.player().id;
    await TM.sendFeedback({ conn: FB, game: 'sixes', text: '  The run button sits under my thumb.  ', screen: 'result', version: 'sixes-v27', device: { w: 390, h: 844, dpr: 3, touch: true, renderer: '3d' } });
    const f1 = await db.one('select * from feedback where player_id = $1', [fbId]);
    ok(f1 && f1.game === 'sixes' && f1.text === 'The run button sits under my thumb.' && f1.screen === 'result' && f1.device.w === 390 && f1.device.touch === true && /node|undici/i.test(f1.device.ua) && f1.status === 'new',
      'feedback from a game is stored with the game, the screen, the version and the device, linked to the player');
    const anonFb = await post('/feedback', { game: 'smash', text: 'No player on this device yet.', screen: 'settings' }, ip(1));
    ok(anonFb.status === 200 && (await db.one(`select player_id from feedback where text like 'No player%'`)).player_id === null, 'feedback with no player token is stored with no player');
    ok((await post('/feedback', { game: 'smash', text: 'x' }, ip(1))).status === 400 && (await post('/feedback', { game: 'smash', text: 'y'.repeat(1001) }, ip(1))).status === 400 && (await post('/feedback', { game: 'golf', text: 'Hello there' }, ip(1))).status === 400,
      'feedback that is too short, too long (over 1000 characters) or for no known game is refused');
    for (let i = 0; i < 4; i++) await post('/feedback', { game: 'smash', text: 'Note number ' + i }, ip(1));
    const slow = await post('/feedback', { game: 'smash', text: 'One more note' }, ip(1));
    ok(slow.status === 429 && (await slow.json()).error === 'slow_down' && (await post('/feedback', { game: 'smash', text: 'From another address' }, ip(2))).status === 200, 'the sixth feedback in an hour from one address is refused (429); another address can still send');
    const lim = await db.query('select k from report_limits'), cols = (await db.query(`select column_name from information_schema.columns where table_name in ('feedback', 'error_reports', 'report_limits')`)).map(r => r.column_name);
    ok(lim.every(r => /^[0-9a-f]{32}$/.test(r.k) && !r.k.includes('203.0.113')) && !cols.some(c => /ip|addr/.test(c)), 'no table keeps an IP address: the rate limit keys on a hash');
    await FB.identity.remove(); ok(!(await db.one('select count(*)::int as n from feedback where player_id = $1', [fbId])).n, 'delete my player deletes that player\'s feedback');

    // error reports: the body the client sends (TM._.errorReport), with sendBeacon's text/plain content type
    const err = new TypeError("Cannot read properties of undefined (reading 'x')"); err.stack = 'TypeError: Cannot read x\n    at frame (https://mmstudios.games/smash/game.js?v=9:1147:12)\n    at https://mmstudios.games/smash/?club=r-tennis:3:1';
    const rep = TM._.errorReport('error', { message: err.message, error: err, filename: 'https://mmstudios.games/smash/game.js?v=9', lineno: 1147, colno: 12 });
    const e1 = await post('/reports/error', Object.assign({}, rep, { game: 'smash', page: '/smash/?c=AB12CD', build: 'abc1234', version: 'smash-0.3' }), Object.assign({ 'content-type': 'text/plain', 'user-agent': 'Mozilla/5.0 (iPhone)' }, ip(3)));
    const r1 = await db.one(`select * from error_reports where game = 'smash'`);
    ok(e1.status === 200 && r1.kind === 'error' && r1.message.startsWith('Cannot read') && r1.source === 'https://mmstudios.games/smash/game.js:1147:12' && r1.page === '/smash/' && r1.build === 'abc1234' && r1.ua === 'Mozilla/5.0 (iPhone)',
      'an error report is stored with its message, file, page, build and browser');
    ok(!/[?]/.test(r1.stack) && r1.stack.includes('game.js:1147:12') && r1.stack.includes('/smash/:3:1'), 'query strings are cut from the stack and the page (a club or challenge code never lands in a report)');
    ok(TM._.errorReport('error', { message: 'Script error.' }) === null && TM._.errorReport('error', { message: 'x', error: { stack: 'at chrome-extension://abc/x.js:1:1' } }) === null && TM._.errorReport('error', { message: 'ResizeObserver loop limit exceeded' }) === null,
      'the client drops reports it cannot act on: hidden cross-origin errors, extensions, ResizeObserver warnings');
    const fe = new Error('fetch failed'), rj = TM._.errorReport('rejection', { reason: fe });
    ok(rj.message === 'Error: fetch failed' && TM._.errorKey(rj) === TM._.errorKey(TM._.errorReport('rejection', { reason: fe })) && TM._.errorKey(rj) !== TM._.errorKey(TM._.errorReport('rejection', { reason: new Error('other') })), 'an unhandled rejection becomes a report; the same error twice has the same key (sent once a page)');
    ok((await post('/reports/error', { game: 'sixes', message: '' }, ip(3))).status === 400 && (await post('/reports/error', { game: 'nope', message: 'x' }, ip(3))).status === 400, 'an empty report or an unknown game is refused');
    await db.query(`insert into report_limits (k, kind, at) select k, 'error', now() from report_limits, generate_series(1, 30) where kind = 'error' limit 30`);
    ok((await post('/reports/error', { game: 'sixes', message: 'too many' }, ip(3))).status === 429, 'more than 30 error reports in an hour from one address are refused');
    await db.query(`insert into error_reports (game, kind, message, at) values ('sixes', 'error', 'old one', now() - interval '91 days')`);
    await post('/reports/error', { game: 'hub', kind: 'resource', message: 'failed to load /core/x.js' }, ip(4));
    ok(!(await db.one(`select count(*)::int as n from error_reports where message = 'old one'`)).n && (await db.one(`select count(*)::int as n from error_reports where game = 'hub' and kind = 'resource'`)).n === 1, 'error reports older than 90 days are deleted; the hub can report too');
    let noApi = null; try { await TM.sendFeedback({ conn: M.connect({ base: false }), game: 'smash', text: 'Static build' }); } catch (e) { noApi = e; }
    ok(noApi && noApi.code === 'no_api', 'a static build with no API does not try to send feedback');
    ok(new Set(TM.EVENTS).size === TM.EVENTS.length && TM.EVENTS.length === 14 && !TM.configured() && !TM.enabled(), 'one event list of 14 names; with no PostHog key analytics is off');
    ok(TM._.noQuery('see https://mmstudios.games/sixes/?club=r-cricket#x and /smash/?c=AB') === 'see https://mmstudios.games/sixes/ and /smash/' && /^[0-9a-f-]{36}$/.test(TM._.uuidv7()) && TM._.uuidv7()[14] === '7',
      'the client cuts query strings from links and makes UUIDv7 session ids');
    ok(TM._.agent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1').$device_type === 'Mobile'
      && TM._.agent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 5).$os === 'iOS'
      && TM._.dnt({ doNotTrack: '1' }) && TM._.dnt({ globalPrivacyControl: true }) && !TM._.dnt({}), 'device class from the user agent (an iPad reads as iOS); Do Not Track and Global Privacy Control turn analytics off'); }

  // ---- guards ----
  ok(await throwsWith(() => A2.request('POST', '/daily/smash/start', { key: M.prevKey(Y) }), 409), 'a daily from two days ago cannot start');
  ok(await throwsWith(() => A2.request('GET', '/boards/cricket'), 404), 'an unknown game is a 404');
  const pre = await fetch(base + '/health', { method: 'OPTIONS', headers: { origin: 'https://scout-sixes.vercel.app' } });
  ok(pre.status === 204 && pre.headers.get('access-control-allow-origin') === 'https://scout-sixes.vercel.app', 'CORS allows the listed Sixes origin');
  const pre2 = await fetch(base + '/health', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }); ok(!pre2.headers.get('access-control-allow-origin'), 'CORS refuses other origins');

  srv.close(); await db.end(); await TDB.drop();
  console.log(`\n${pass} passed, ${fail} failed (API, core ${M.VERSION})`);
  process.exitCode = fail ? 1 : 0;
})().catch(async e => { console.error(e); process.exitCode = 1; await db.end().catch(() => {}); await TDB.drop().catch(() => {}); process.exit(1); });
